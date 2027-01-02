#define _GNU_SOURCE
#include <drm_fourcc.h>
#include <linux/input-event-codes.h>
#include <png.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
#include <wayland-server-core.h>
#include <wlr/backend.h>
#include <wlr/backend/session.h>
#include <wlr/interfaces/wlr_buffer.h>
#include <wlr/render/allocator.h>
#include <wlr/render/pixman.h>
#include <wlr/render/wlr_renderer.h>
#include <wlr/types/wlr_compositor.h>
#include <wlr/types/wlr_cursor.h>
#include <wlr/types/wlr_cursor_shape_v1.h>
#include <wlr/types/wlr_data_device.h>
#include <wlr/types/wlr_keyboard.h>
#include <wlr/types/wlr_layer_shell_v1.h>
#include <wlr/types/wlr_output_layout.h>
#include <wlr/types/wlr_pointer.h>
#include <wlr/types/wlr_primary_selection.h>
#include <wlr/types/wlr_primary_selection_v1.h>
#include <wlr/types/wlr_scene.h>
#include <wlr/types/wlr_screencopy_v1.h>
#include <wlr/types/wlr_xdg_output_v1.h>
#include <wlr/types/wlr_seat.h>
#include <wlr/types/wlr_subcompositor.h>
#include <wlr/types/wlr_viewporter.h>
#include <wlr/types/wlr_xcursor_manager.h>
#include <wlr/types/wlr_xdg_decoration_v1.h>
#include <wlr/types/wlr_xdg_shell.h>
#include <wlr/util/log.h>
#include <xkbcommon/xkbcommon.h>

enum { WORKSPACES = 5, GAP = 8 };
struct split {
    struct split *parent, *children[2];
    struct view *view;
    bool vertical;
};

struct desktop {
    struct wl_display *display;
    struct wlr_session *session;
    struct wlr_renderer *renderer;
    struct wlr_allocator *allocator;
    struct wlr_output_layout *layout;
    struct wlr_scene_output_layout *scene_layout;
    struct wlr_scene *scene;
    struct wlr_buffer *wallpaper;
    struct wlr_scene_tree *windows, *layers[4];
    struct wlr_seat *seat;
    struct wlr_cursor *cursor;
    struct wlr_xcursor_manager *cursors;
    struct wl_list outputs, views, panels, keyboards;
    struct view *focused;
    struct split *tiles[WORKSPACES];
    unsigned workspace;
    bool letter_shortcuts;
    char workspace_path[sizeof(((struct sockaddr_un *)0)->sun_path)];
    char display_path[sizeof(((struct sockaddr_un *)0)->sun_path)];
    struct wl_listener new_output, new_input, new_view, new_popup, new_panel;
    struct wl_listener motion, absolute, button, axis, frame, selection, primary;
    struct wl_listener decoration, cursor_request, cursor_shape;
};

struct output {
    struct desktop *desktop;
    struct wlr_output *device;
    struct wlr_scene_output *scene;
    struct wlr_scene_buffer *wallpaper;
    struct wlr_box usable;
    struct wl_list link;
    struct wl_listener frame, commit, destroy;
};

struct view {
    struct desktop *desktop;
    struct wlr_xdg_toplevel *toplevel;
    struct wlr_scene_tree *tree;
    unsigned workspace;
    bool mapped, floating;
    struct wlr_box tile;
    struct split leaf;
    unsigned tiled_workspace;
    bool in_layout;
    int preferred_width, preferred_height;
    struct wl_list link;
    struct wl_listener map, unmap, commit, destroy, maximize, fullscreen;
};

struct panel {
    struct desktop *desktop;
    struct wlr_layer_surface_v1 *surface;
    struct wlr_scene_layer_surface_v1 *scene;
    struct wl_list link;
    struct wl_listener commit, destroy, map, unmap;
};

struct keyboard {
    struct desktop *desktop;
    struct wlr_keyboard *device;
    struct wl_list link;
    struct wl_listener key, modifiers, destroy;
    bool consumed[256];
};

static void subscribe(struct wl_signal *signal, struct wl_listener *listener,
        wl_notify_func_t handler) {
    listener->notify = handler;
    wl_signal_add(signal, listener);
}

static void launch(const char *command) {
    pid_t child = fork();
    if (child == 0) {
        signal(SIGCHLD, SIG_DFL);
        setsid();
        execl("/bin/sh", "sh", "-c", command, (char *)NULL);
        _exit(127);
    }
}

static struct output *main_output(struct desktop *desktop) {
    if (wl_list_empty(&desktop->outputs)) {
        return NULL;
    }
    struct output *output;
    return wl_container_of(desktop->outputs.next, output, link);
}

static void enter_surface(struct desktop *desktop, struct wlr_surface *surface) {
    struct wlr_keyboard *keyboard = wlr_seat_get_keyboard(desktop->seat);
    if (keyboard) {
        wlr_seat_keyboard_notify_enter(desktop->seat, surface,
            keyboard->keycodes, keyboard->num_keycodes, &keyboard->modifiers);
    } else {
        wlr_seat_keyboard_notify_enter(desktop->seat, surface, NULL, 0, NULL);
    }
}

static void focus(struct desktop *desktop, struct view *view) {
    if (desktop->focused && desktop->focused != view) {
        wlr_xdg_toplevel_set_activated(desktop->focused->toplevel, false);
    }
    desktop->focused = view;
    if (view) {
        wlr_xdg_toplevel_set_activated(view->toplevel, true);
        enter_surface(desktop, view->toplevel->base->surface);
    } else {
        wlr_seat_keyboard_notify_clear_focus(desktop->seat);
    }
}

static void restore_focus(struct desktop *desktop) {
    struct view *view;
    wl_list_for_each_reverse(view, &desktop->views, link) {
        if (view->mapped && view->workspace == desktop->workspace) {
            focus(desktop, view);
            return;
        }
    }
    focus(desktop, NULL);
}

struct wallpaper_image {
    struct wlr_buffer buffer;
    void *pixels;
};

static void wallpaper_destroy(struct wlr_buffer *buffer) {
    struct wallpaper_image *image = wl_container_of(buffer, image, buffer);
    free(image->pixels);
    free(image);
}

static bool wallpaper_data(struct wlr_buffer *buffer, uint32_t flags,
        void **data, uint32_t *format, size_t *stride) {
    if (flags != WLR_BUFFER_DATA_PTR_ACCESS_READ) {
        return false;
    }
    struct wallpaper_image *image = wl_container_of(buffer, image, buffer);
    *data = image->pixels;
    *format = DRM_FORMAT_XRGB8888;
    *stride = (size_t)buffer->width * 4;
    return true;
}

static void wallpaper_end_access(struct wlr_buffer *buffer) {
    (void)buffer;
}

static const struct wlr_buffer_impl wallpaper_implementation = {
    .destroy = wallpaper_destroy,
    .begin_data_ptr_access = wallpaper_data,
    .end_data_ptr_access = wallpaper_end_access,
};

static struct wlr_buffer *read_wallpaper(const char *path) {
    png_image png = {.version = PNG_IMAGE_VERSION};
    if (!png_image_begin_read_from_file(&png, path)) {
        return NULL;
    }
    // Bound resident pixel data to 128 MiB per wallpaper.
    if ((uint64_t)png.width * png.height > 32 * 1024 * 1024) {
        png_image_free(&png);
        return NULL;
    }
    struct wallpaper_image *image = calloc(1, sizeof(*image));
    if (!image) {
        png_image_free(&png);
        return NULL;
    }
    png.format = PNG_FORMAT_BGRA;
    image->pixels = malloc(PNG_IMAGE_SIZE(png));
    if (!image->pixels || !png_image_finish_read(&png, NULL, image->pixels, 0, NULL)) {
        png_image_free(&png);
        wallpaper_destroy(&image->buffer);
        return NULL;
    }
    wlr_buffer_init(&image->buffer, &wallpaper_implementation, png.width, png.height);
    png_image_free(&png);
    return &image->buffer;
}

static void arrange_wallpaper(struct output *output, const struct wlr_box *area) {
    struct wlr_buffer *image = output->desktop->wallpaper;
    if (!image || !area->width || !area->height) {
        return;
    }
    double width = image->width;
    double height = image->height;
    double ratio = (double)area->width / area->height;
    if (width / height > ratio) {
        width = height * ratio;
    } else {
        height = width / ratio;
    }
    struct wlr_fbox crop = {(image->width - width) / 2, (image->height - height) / 2, width, height};
    wlr_scene_buffer_set_source_box(output->wallpaper, &crop);
    wlr_scene_buffer_set_dest_size(output->wallpaper, area->width, area->height);
    wlr_scene_node_set_position(&output->wallpaper->node, area->x, area->y);
}

static void reload_wallpaper(struct desktop *desktop) {
    char *path = NULL;
    const char *home = getenv("HOME");
    struct wlr_buffer *image = NULL;
    char theme[16] = "obsidian";
    if (home && asprintf(&path, "%s/.config/hemos/theme", home) >= 0) {
        FILE *file = fopen(path, "r");
        if (file) {
            if (fscanf(file, "%15s", theme) != 1) {
                strcpy(theme, "obsidian");
            }
            fclose(file);
        }
        free(path);
    }
    if (strcmp(theme, "dusk") != 0 && strcmp(theme, "paper") != 0 &&
            strcmp(theme, "nord") != 0 && strcmp(theme, "github-dark") != 0 &&
            strcmp(theme, "catppuccin") != 0 && strcmp(theme, "tokyo-night") != 0) {
        strcpy(theme, "obsidian");
    }
    if (home && asprintf(&path, "%s/.config/hemos/wallpaper-%s.png", home, theme) >= 0) {
        image = read_wallpaper(path);
        free(path);
    }
    if (!image && home && strcmp(theme, "obsidian") == 0 &&
            asprintf(&path, "%s/.config/hemos/wallpaper.png", home) >= 0) {
        image = read_wallpaper(path);
        free(path);
    }
    if (!image && strcmp(theme, "obsidian") != 0 &&
            asprintf(&path, "/usr/share/hemos/wallpapers/%s-default.png", theme) >= 0) {
        image = read_wallpaper(path);
        free(path);
    }
    if (!image) {
        image = read_wallpaper("/usr/share/hemos/wallpaper.png");
    }
    if (!image) {
        return;
    }
    struct wlr_buffer *previous = desktop->wallpaper;
    desktop->wallpaper = image;
    struct output *output;
    wl_list_for_each(output, &desktop->outputs, link) {
        struct wlr_box area;
        wlr_output_layout_get_box(desktop->layout, output->device, &area);
        wlr_scene_buffer_set_buffer(output->wallpaper, image);
        arrange_wallpaper(output, &area);
    }
    if (previous) {
        wlr_buffer_drop(previous);
    }
}

static void detach_tile(struct view *view) {
    if (!view->in_layout) {
        return;
    }
    struct split *parent = view->leaf.parent;
    struct split **root = &view->desktop->tiles[view->tiled_workspace];
    if (parent) {
        struct split *sibling = parent->children[parent->children[0] == &view->leaf];
        struct split *grandparent = parent->parent;
        sibling->parent = grandparent;
        if (grandparent) {
            grandparent->children[grandparent->children[1] == parent] = sibling;
        } else {
            *root = sibling;
        }
        free(parent);
    } else {
        *root = NULL;
    }
    view->leaf.parent = NULL;
    view->in_layout = false;
}

static void attach_tile(struct view *view) {
    struct desktop *desktop = view->desktop;
    struct split **root = &desktop->tiles[view->workspace];
    struct split *target = *root;
    if (!target) {
        *root = &view->leaf;
    } else {
        while (!target->view) {
            target = target->children[0];
        }
        double x = desktop->cursor->x, y = desktop->cursor->y;
        struct view *candidate;
        wl_list_for_each(candidate, &desktop->views, link) {
            const struct wlr_box *box = &candidate->tile;
            if (candidate->in_layout && candidate->tiled_workspace == view->workspace &&
                    x >= box->x && x < box->x + box->width &&
                    y >= box->y && y < box->y + box->height) {
                target = &candidate->leaf;
                break;
            }
        }
        if (&candidate->link == &desktop->views && desktop->focused &&
                desktop->focused->in_layout && desktop->focused->tiled_workspace == view->workspace) {
            target = &desktop->focused->leaf;
        }
        struct split *branch = calloc(1, sizeof(*branch));
        if (!branch) {
            return;
        }
        branch->parent = target->parent;
        branch->vertical = branch->parent && !branch->parent->vertical;
        const struct wlr_box *box = &target->view->tile;
        bool after = branch->vertical ? y >= box->y + box->height / 2 :
            x >= box->x + box->width / 2;
        branch->children[after] = &view->leaf;
        branch->children[!after] = target;
        if (branch->parent) {
            branch->parent->children[branch->parent->children[1] == target] = branch;
        } else {
            *root = branch;
        }
        target->parent = branch;
        view->leaf.parent = branch;
    }
    view->leaf.view = view;
    view->tiled_workspace = view->workspace;
    view->in_layout = true;
}

static void layout_tiles(struct split *node, struct wlr_box area) {
    if (!node) {
        return;
    }
    if (node->view) {
        node->view->tile = area;
        return;
    }
    struct wlr_box second = area;
    if (node->vertical) {
        int gap = area.height > GAP + 2 ? GAP : 0;
        area.height = (area.height - gap) / 2;
        second.y += area.height + gap;
        second.height -= area.height + gap;
    } else {
        int gap = area.width > GAP + 2 ? GAP : 0;
        area.width = (area.width - gap) / 2;
        second.x += area.width + gap;
        second.width -= area.width + gap;
    }
    layout_tiles(node->children[0], area);
    layout_tiles(node->children[1], second);
}

static void arrange(struct desktop *desktop) {
    struct output *output;
    wl_list_for_each(output, &desktop->outputs, link) {
        struct wlr_box full;
        wlr_output_layout_get_box(desktop->layout, output->device, &full);
        output->usable = full;
        arrange_wallpaper(output, &full);
        for (int exclusive = 1; exclusive >= 0; --exclusive) {
            for (int layer = 3; layer >= 0; --layer) {
                struct panel *panel;
                wl_list_for_each(panel, &desktop->panels, link) {
                    struct wlr_layer_surface_v1 *surface = panel->surface;
                    if (surface->output != output->device ||
                            (!surface->initialized && !surface->initial_commit) ||
                            (int)surface->current.layer != layer ||
                            (surface->current.exclusive_zone > 0) != exclusive) {
                        continue;
                    }
                    wlr_scene_node_reparent(&panel->scene->tree->node, desktop->layers[layer]);
                    struct wlr_box usable = output->usable;
                    wlr_scene_layer_surface_v1_configure(panel->scene, &full, &usable);
                    if (surface->surface->mapped) {
                        output->usable = usable;
                    }
                }
            }
        }
    }

    output = main_output(desktop);
    if (!output) {
        return;
    }
    struct wlr_box area = output->usable;
    struct view *view;
    wl_list_for_each(view, &desktop->views, link) {
        if (!view->mapped || view->floating || view->tiled_workspace != view->workspace) {
            detach_tile(view);
        }
    }
    wl_list_for_each(view, &desktop->views, link) {
        if (view->mapped && !view->floating && !view->in_layout) {
            attach_tile(view);
        }
    }
    layout_tiles(desktop->tiles[desktop->workspace], (struct wlr_box){
        area.x + GAP, area.y + GAP, area.width - 2 * GAP, area.height - 2 * GAP,
    });
    wl_list_for_each(view, &desktop->views, link) {
        bool visible = view->mapped && view->workspace == desktop->workspace;
        wlr_scene_node_set_enabled(&view->tree->node, visible);
        if (!visible) {
            continue;
        }
        int left = GAP;
        int width = area.width - 2 * GAP;
        int height = area.height - 2 * GAP;
        int top = GAP;
        if (view->floating) {
            int preferred_width = view->preferred_width ? view->preferred_width : area.width * 3 / 4;
            int preferred_height = view->preferred_height ? view->preferred_height : area.height * 3 / 4;
            width = preferred_width < width ? preferred_width : width;
            height = preferred_height < height ? preferred_height : height;
            left = (area.width - width) / 2;
            top = (area.height - height) / 2;
        }
        if (view->floating || !view->in_layout) {
            view->tile = (struct wlr_box){area.x + left, area.y + top, width, height};
        }
        width = view->tile.width;
        height = view->tile.height;
        wlr_scene_node_set_position(&view->tree->node, view->tile.x, view->tile.y);
        uint32_t edges = view->floating ? 0 :
            WLR_EDGE_TOP | WLR_EDGE_BOTTOM | WLR_EDGE_LEFT | WLR_EDGE_RIGHT;
        wlr_xdg_toplevel_set_tiled(view->toplevel, edges);
        wlr_xdg_toplevel_set_size(view->toplevel, width > 0 ? width : 1,
            height > 0 ? height : 1);
    }
}

static void publish_workspace(struct desktop *desktop) {
    if (!desktop->workspace_path[0]) {
        return;
    }
    FILE *state = fopen(desktop->workspace_path, "w");
    if (state) {
        fprintf(state, "%u\n", desktop->workspace + 1);
        fclose(state);
    }
}

static void switch_workspace(struct desktop *desktop, unsigned workspace, bool move) {
    if (move && desktop->focused) {
        desktop->focused->workspace = workspace;
    }
    desktop->workspace = workspace;
    publish_workspace(desktop);
    arrange(desktop);
    restore_focus(desktop);
}

static void output_frame(struct wl_listener *listener, void *data) {
    (void)data;
    struct output *output = wl_container_of(listener, output, frame);
    wlr_scene_output_commit(output->scene, NULL);
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    wlr_scene_output_send_frame_done(output->scene, &now);
}

static void publish_display(struct desktop *desktop) {
    if (!desktop->display_path[0]) {
        return;
    }
    FILE *state = fopen(desktop->display_path, "w");
    if (!state) {
        return;
    }
    struct output *output = main_output(desktop);
    if (output) {
        struct wlr_output *device = output->device;
        fprintf(state, "%s · %dx%d\n", device->name, device->width, device->height);
        struct wlr_output_mode *mode;
        wl_list_for_each(mode, &device->modes, link) {
            bool shown = mode == wlr_output_preferred_mode(device) ||
                (mode->width == 1920 && mode->height == 1080) ||
                (mode->width == 1600 && (mode->height == 900 || mode->height == 1200)) ||
                (mode->width == 1440 && mode->height == 900) ||
                (mode->width == 1280 && (mode->height == 960 || mode->height == 800 || mode->height == 720));
            if (shown) {
                fprintf(state, "%dx%d\n", mode->width, mode->height);
            }
        }
    }
    fclose(state);
}

static void set_resolution(struct desktop *desktop, const char *resolution) {
    struct output *output = main_output(desktop);
    if (!output) {
        return;
    }
    struct wlr_output_mode *best = NULL;
    struct wlr_output_mode *mode;
    wl_list_for_each(mode, &output->device->modes, link) {
        char name[32];
        snprintf(name, sizeof(name), "%dx%d", mode->width, mode->height);
        if (strcmp(resolution, name) == 0 && (!best || mode->refresh > best->refresh)) {
            best = mode;
        }
    }
    if (!best || best == output->device->current_mode) {
        return;
    }
    struct wlr_output_state state;
    wlr_output_state_init(&state);
    wlr_output_state_set_mode(&state, best);
    if (wlr_output_test_state(output->device, &state)) {
        wlr_output_commit_state(output->device, &state);
    }
    wlr_output_state_finish(&state);
}

static void output_commit(struct wl_listener *listener, void *data) {
    struct output *output = wl_container_of(listener, output, commit);
    const struct wlr_output_event_commit *event = data;
    if (event->state->committed & (WLR_OUTPUT_STATE_MODE | WLR_OUTPUT_STATE_SCALE |
            WLR_OUTPUT_STATE_TRANSFORM)) {
        arrange(output->desktop);
        publish_display(output->desktop);
    }
}

static void output_destroy(struct wl_listener *listener, void *data) {
    (void)data;
    struct output *output = wl_container_of(listener, output, destroy);
    struct desktop *desktop = output->desktop;
    struct panel *panel, *next;
    wl_list_for_each_safe(panel, next, &desktop->panels, link) {
        if (panel->surface->output == output->device) {
            wlr_layer_surface_v1_destroy(panel->surface);
        }
    }
    wlr_scene_node_destroy(&output->wallpaper->node);
    wl_list_remove(&output->link);
    wl_list_remove(&output->frame.link);
    wl_list_remove(&output->commit.link);
    wl_list_remove(&output->destroy.link);
    free(output);
    arrange(desktop);
    publish_display(desktop);
}

static void new_output(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, new_output);
    struct wlr_output *device = data;
    if (!wlr_output_init_render(device, desktop->allocator, desktop->renderer)) {
        return;
    }
    struct wlr_output_state state;
    wlr_output_state_init(&state);
    wlr_output_state_set_enabled(&state, true);
    struct wlr_output_mode *mode = wlr_output_preferred_mode(device);
    if (mode) {
        wlr_output_state_set_mode(&state, mode);
    }
    bool enabled = wlr_output_commit_state(device, &state);
    wlr_output_state_finish(&state);
    if (!enabled) {
        return;
    }
    /* Virtio scanout uses the guest-rendered cursor, including in VM screenshots. */
    if (strncmp(device->name, "Virtual-", 8) == 0) {
        wlr_output_lock_software_cursors(device, true);
    }
    struct output *output = calloc(1, sizeof(*output));
    output->desktop = desktop;
    output->device = device;
    struct wlr_output_layout_output *entry = wlr_output_layout_add_auto(desktop->layout, device);
    output->scene = wlr_scene_output_create(desktop->scene, device);
    output->wallpaper = wlr_scene_buffer_create(desktop->layers[0], desktop->wallpaper);
    wlr_scene_node_lower_to_bottom(&output->wallpaper->node);
    wlr_scene_output_layout_add_output(desktop->scene_layout, entry, output->scene);
    wl_list_insert(desktop->outputs.prev, &output->link);
    subscribe(&device->events.frame, &output->frame, output_frame);
    subscribe(&device->events.commit, &output->commit, output_commit);
    subscribe(&device->events.destroy, &output->destroy, output_destroy);
    arrange(desktop);
    publish_display(desktop);
}

static void view_map(struct wl_listener *listener, void *data) {
    (void)data;
    struct view *view = wl_container_of(listener, view, map);
    view->mapped = true;
    const char *title = view->toplevel->title;
    if (view->toplevel->parent || (title &&
            (strcmp(title, "hemOS Launcher") == 0 || strcmp(title, "hemOS Hub") == 0 ||
             strcmp(title, "hemOS Calculator") == 0 || strcmp(title, "hemOS Welcome") == 0 ||
             strcmp(title, "hemOS Screenshot") == 0 ||
             strcmp(title, "hemOS Setup") == 0 || strcmp(title, "hemOS Shortcuts") == 0 || strcmp(title, "hemOS Calendar") == 0 ||
             strcmp(title, "hemOS Wallpapers") == 0 || strcmp(title, "hemOS Quick Settings") == 0))) {
        view->floating = true;
        view->preferred_width = view->toplevel->base->surface->current.width;
        view->preferred_height = view->toplevel->base->surface->current.height;
        wlr_scene_node_raise_to_top(&view->tree->node);
    }
    arrange(view->desktop);
    if (view->workspace == view->desktop->workspace) {
        focus(view->desktop, view);
    }
}

static void view_unmap(struct wl_listener *listener, void *data) {
    (void)data;
    struct view *view = wl_container_of(listener, view, unmap);
    view->mapped = false;
    arrange(view->desktop);
    if (view->desktop->focused == view) {
        restore_focus(view->desktop);
    }
}

static void view_commit(struct wl_listener *listener, void *data) {
    (void)data;
    struct view *view = wl_container_of(listener, view, commit);
    if (view->toplevel->base->initial_commit) {
        wlr_xdg_surface_schedule_configure(view->toplevel->base);
    }
}

static void view_destroy(struct wl_listener *listener, void *data) {
    (void)data;
    struct view *view = wl_container_of(listener, view, destroy);
    detach_tile(view);
    wl_list_remove(&view->maximize.link);
    wl_list_remove(&view->fullscreen.link);
    wl_list_remove(&view->map.link);
    wl_list_remove(&view->unmap.link);
    wl_list_remove(&view->commit.link);
    wl_list_remove(&view->destroy.link);
    wl_list_remove(&view->link);
    free(view);
}

static void view_maximize(struct wl_listener *listener, void *data) {
    (void)data;
    struct view *view = wl_container_of(listener, view, maximize);
    if (view->toplevel->base->initialized) {
        wlr_xdg_surface_schedule_configure(view->toplevel->base);
    }
}

static void view_fullscreen(struct wl_listener *listener, void *data) {
    (void)data;
    struct view *view = wl_container_of(listener, view, fullscreen);
    if (view->toplevel->base->initialized) {
        wlr_xdg_surface_schedule_configure(view->toplevel->base);
    }
}

static void new_view(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, new_view);
    struct wlr_xdg_toplevel *toplevel = data;
    struct view *view = calloc(1, sizeof(*view));
    view->desktop = desktop;
    view->toplevel = toplevel;
    view->workspace = desktop->workspace;
    view->tree = wlr_scene_xdg_surface_create(desktop->windows, toplevel->base);
    toplevel->base->data = view->tree;
    view->tree->node.data = view;
    wlr_scene_node_set_enabled(&view->tree->node, false);
    wl_list_insert(desktop->views.prev, &view->link);
    subscribe(&toplevel->base->surface->events.map, &view->map, view_map);
    subscribe(&toplevel->base->surface->events.unmap, &view->unmap, view_unmap);
    subscribe(&toplevel->base->surface->events.commit, &view->commit, view_commit);
    subscribe(&toplevel->events.destroy, &view->destroy, view_destroy);
    subscribe(&toplevel->events.request_maximize, &view->maximize, view_maximize);
    subscribe(&toplevel->events.request_fullscreen, &view->fullscreen, view_fullscreen);
}

struct popup {
    struct wlr_xdg_popup *popup;
    struct wl_listener commit, destroy;
};

static void popup_commit(struct wl_listener *listener, void *data) {
    (void)data;
    struct popup *popup = wl_container_of(listener, popup, commit);
    if (popup->popup->base->initial_commit) {
        wlr_xdg_surface_schedule_configure(popup->popup->base);
    }
}

static void popup_destroy(struct wl_listener *listener, void *data) {
    (void)data;
    struct popup *popup = wl_container_of(listener, popup, destroy);
    wl_list_remove(&popup->commit.link);
    wl_list_remove(&popup->destroy.link);
    free(popup);
}

static void new_popup(struct wl_listener *listener, void *data) {
    (void)listener;
    struct wlr_xdg_popup *popup = data;
    struct wlr_xdg_surface *parent = popup->parent ?
        wlr_xdg_surface_try_from_wlr_surface(popup->parent) : NULL;
    struct wlr_layer_surface_v1 *layer = popup->parent ?
        wlr_layer_surface_v1_try_from_wlr_surface(popup->parent) : NULL;
    struct wlr_scene_tree *tree = parent ? parent->data : NULL;
    if (layer) {
        struct panel *panel = layer->data;
        tree = panel->scene->tree;
    }
    if (tree) {
        popup->base->data = wlr_scene_xdg_surface_create(tree, popup->base);
    }
    struct popup *state = calloc(1, sizeof(*state));
    state->popup = popup;
    subscribe(&popup->base->surface->events.commit, &state->commit, popup_commit);
    subscribe(&popup->events.destroy, &state->destroy, popup_destroy);
}

static void panel_commit(struct wl_listener *listener, void *data) {
    (void)data;
    struct panel *panel = wl_container_of(listener, panel, commit);
    if (panel->surface->initial_commit || panel->surface->current.committed) {
        arrange(panel->desktop);
    }
}

static void panel_map(struct wl_listener *listener, void *data) {
    (void)data;
    struct panel *panel = wl_container_of(listener, panel, map);
    arrange(panel->desktop);
    if (panel->surface->current.keyboard_interactive ==
            ZWLR_LAYER_SURFACE_V1_KEYBOARD_INTERACTIVITY_EXCLUSIVE) {
        enter_surface(panel->desktop, panel->surface->surface);
    }
}

static void panel_unmap(struct wl_listener *listener, void *data) {
    (void)data;
    struct panel *panel = wl_container_of(listener, panel, unmap);
    if (panel->desktop->seat->keyboard_state.focused_surface == panel->surface->surface) {
        restore_focus(panel->desktop);
    }
    arrange(panel->desktop);
}

static void panel_destroy(struct wl_listener *listener, void *data) {
    (void)data;
    struct panel *panel = wl_container_of(listener, panel, destroy);
    struct desktop *desktop = panel->desktop;
    wl_list_remove(&panel->link);
    wl_list_remove(&panel->commit.link);
    wl_list_remove(&panel->map.link);
    wl_list_remove(&panel->unmap.link);
    wl_list_remove(&panel->destroy.link);
    free(panel);
    arrange(desktop);
}

static void new_panel(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, new_panel);
    struct wlr_layer_surface_v1 *surface = data;
    struct output *output = main_output(desktop);
    if (!surface->output && !output) {
        wlr_layer_surface_v1_destroy(surface);
        return;
    }
    if (!surface->output) {
        surface->output = output->device;
    }
    struct panel *panel = calloc(1, sizeof(*panel));
    panel->desktop = desktop;
    panel->surface = surface;
    panel->scene = wlr_scene_layer_surface_v1_create(
        desktop->layers[surface->pending.layer], surface);
    surface->data = panel;
    wl_list_insert(desktop->panels.prev, &panel->link);
    subscribe(&surface->surface->events.commit, &panel->commit, panel_commit);
    subscribe(&surface->surface->events.map, &panel->map, panel_map);
    subscribe(&surface->surface->events.unmap, &panel->unmap, panel_unmap);
    subscribe(&surface->events.destroy, &panel->destroy, panel_destroy);
}

static void focus_direction(struct desktop *desktop, int horizontal, int vertical) {
    struct view *current = desktop->focused;
    if (!current) {
        restore_focus(desktop);
        return;
    }
    struct view *closest = NULL;
    int best = 0;
    struct view *view;
    wl_list_for_each(view, &desktop->views, link) {
        if (view == current || !view->mapped || view->workspace != desktop->workspace) {
            continue;
        }
        int dx = view->tile.x + view->tile.width / 2 - current->tile.x - current->tile.width / 2;
        int dy = view->tile.y + view->tile.height / 2 - current->tile.y - current->tile.height / 2;
        int forward = horizontal * dx + vertical * dy;
        int sideways = horizontal * dy + vertical * dx;
        if (forward <= 0) {
            continue;
        }
        int distance = forward + 2 * abs(sideways);
        if (!closest || distance < best) {
            closest = view;
            best = distance;
        }
    }
    if (closest) {
        focus(desktop, closest);
        if (closest->floating) {
            wlr_scene_node_raise_to_top(&closest->tree->node);
        }
    }
}

static bool letter_shortcuts(void) {
    const char *home = getenv("HOME");
    if (!home) {
        return false;
    }
    char *path;
    if (asprintf(&path, "%s/.config/hemos/shortcuts", home) < 0) {
        return false;
    }
    FILE *file = fopen(path, "r");
    free(path);
    if (!file) {
        return false;
    }
    char profile[16];
    bool enabled = fgets(profile, sizeof(profile), file) &&
        strcmp(profile, "letters\n") == 0;
    fclose(file);
    return enabled;
}

static bool shortcut(struct desktop *desktop, xkb_keysym_t key, uint32_t mods) {
    if (key == XKB_KEY_Print && !(mods & (WLR_MODIFIER_CTRL | WLR_MODIFIER_ALT | WLR_MODIFIER_LOGO))) {
        launch(mods & WLR_MODIFIER_SHIFT ? "hemos-screenshot region" : "hemos-screenshot screen");
        return true;
    }
    uint32_t vt_mods = WLR_MODIFIER_CTRL | WLR_MODIFIER_ALT;
    if (desktop->session && (mods & vt_mods) == vt_mods &&
            key >= XKB_KEY_F1 && key <= XKB_KEY_F12) {
        return wlr_session_change_vt(desktop->session, key - XKB_KEY_F1 + 1);
    }
    if (!(mods & WLR_MODIFIER_LOGO) || (mods & (WLR_MODIFIER_CTRL | WLR_MODIFIER_ALT))) {
        return false;
    }
    bool shift = mods & WLR_MODIFIER_SHIFT;
    if (key >= XKB_KEY_1 && key <= XKB_KEY_5) {
        switch_workspace(desktop, key - XKB_KEY_1, shift);
        return true;
    }
    if (shift) {
        if (key == XKB_KEY_a) {
            launch("hemos-terminal --hold -- hemos-dev-setup agent");
            return true;
        }
        if (key == XKB_KEY_e) {
            wl_display_terminate(desktop->display);
            return true;
        }
        return false;
    }
    if (desktop->letter_shortcuts) {
        switch (key) {
        case XKB_KEY_s: key = XKB_KEY_Return; break;
        case XKB_KEY_d: key = XKB_KEY_space; break;
        case XKB_KEY_f: key = XKB_KEY_e; break;
        case XKB_KEY_w: key = XKB_KEY_b; break;
        case XKB_KEY_Return:
        case XKB_KEY_space:
        case XKB_KEY_e:
        case XKB_KEY_b: return false;
        default: break;
        }
    }
    switch (key) {
    case XKB_KEY_Return: launch("exec hemos-terminal"); break;
    case XKB_KEY_space: launch("hemos-launcher"); break;
    case XKB_KEY_a: launch("hemos-hub"); break;
    case XKB_KEY_b: launch("hemos-browser"); break;
    case XKB_KEY_e: launch("hemos-app files"); break;
    case XKB_KEY_t: launch("hemos theme next"); break;
    case XKB_KEY_h: focus_direction(desktop, -1, 0); break;
    case XKB_KEY_j: focus_direction(desktop, 0, 1); break;
    case XKB_KEY_k: focus_direction(desktop, 0, -1); break;
    case XKB_KEY_l: focus_direction(desktop, 1, 0); break;
    case XKB_KEY_q:
        if (desktop->focused) {
            wlr_xdg_toplevel_send_close(desktop->focused->toplevel);
        }
        break;
    case XKB_KEY_v:
        if (desktop->focused) {
            struct view *view = desktop->focused;
            view->floating = !view->floating;
            wlr_scene_node_raise_to_top(&view->tree->node);
            arrange(desktop);
        }
        break;
    default: return false;
    }
    return true;
}

static void keyboard_key(struct wl_listener *listener, void *data) {
    struct keyboard *keyboard = wl_container_of(listener, keyboard, key);
    struct wlr_keyboard_key_event *event = data;
    struct wlr_keyboard *device = keyboard->device;
    wlr_seat_set_keyboard(keyboard->desktop->seat, device);
    if (event->keycode < sizeof(keyboard->consumed)) {
        bool *consumed = &keyboard->consumed[event->keycode];
        if (event->state == WL_KEYBOARD_KEY_STATE_PRESSED) {
            const xkb_keysym_t *symbols;
            xkb_layout_index_t layout = xkb_state_key_get_layout(device->xkb_state, event->keycode + 8);
            int count = xkb_keymap_key_get_syms_by_level(device->keymap,
                event->keycode + 8, layout, 0, &symbols);
            xkb_keysym_t symbol = count > 0 ? symbols[0] : XKB_KEY_NoSymbol;
            // French and some other layouts need Shift for digits, so match workspace keys by position.
            uint32_t mods = wlr_keyboard_get_modifiers(device);
            if ((mods & WLR_MODIFIER_LOGO) && event->keycode >= KEY_1 && event->keycode < KEY_1 + WORKSPACES) {
                symbol = XKB_KEY_1 + event->keycode - KEY_1;
            }
            *consumed = shortcut(keyboard->desktop, symbol, mods);
            if (*consumed) {
                return;
            }
        } else if (*consumed) {
            *consumed = false;
            return;
        }
    }
    wlr_seat_keyboard_notify_key(keyboard->desktop->seat, event->time_msec,
        event->keycode, event->state);
}

static void keyboard_modifiers(struct wl_listener *listener, void *data) {
    (void)data;
    struct keyboard *keyboard = wl_container_of(listener, keyboard, modifiers);
    wlr_seat_set_keyboard(keyboard->desktop->seat, keyboard->device);
    wlr_seat_keyboard_notify_modifiers(keyboard->desktop->seat, &keyboard->device->modifiers);
}

static void keyboard_destroy(struct wl_listener *listener, void *data) {
    (void)data;
    struct keyboard *keyboard = wl_container_of(listener, keyboard, destroy);
    wl_list_remove(&keyboard->link);
    wl_list_remove(&keyboard->key.link);
    wl_list_remove(&keyboard->modifiers.link);
    wl_list_remove(&keyboard->destroy.link);
    free(keyboard);
}

// A NULL layout follows the XKB_DEFAULT_* environment variables.
static struct xkb_keymap *load_keymap(const struct xkb_rule_names *layout) {
    struct xkb_context *context = xkb_context_new(XKB_CONTEXT_NO_FLAGS);
    if (!context) {
        return NULL;
    }
    struct xkb_keymap *keymap = xkb_keymap_new_from_names(context, layout, XKB_KEYMAP_COMPILE_NO_FLAGS);
    xkb_context_unref(context);
    return keymap;
}

// Takes LAYOUT:VARIANT:OPTIONS and keeps the current keyboard when the layout is unknown.
static void set_keyboard_layout(struct desktop *desktop, char *value) {
    char *variant = strchr(value, ':');
    char *options = variant ? strchr(variant + 1, ':') : NULL;
    if (!options) {
        return;
    }
    *variant++ = '\0';
    *options++ = '\0';
    struct xkb_keymap *keymap = load_keymap(&(struct xkb_rule_names){
        .layout = value, .variant = variant, .options = options});
    if (!keymap) {
        wlr_log(WLR_ERROR, "Unknown keyboard layout %s", value);
        return;
    }
    // Keyboards plugged in later and programs started later use the same layout.
    setenv("XKB_DEFAULT_LAYOUT", value, 1);
    setenv("XKB_DEFAULT_VARIANT", variant, 1);
    setenv("XKB_DEFAULT_OPTIONS", options, 1);
    struct keyboard *keyboard;
    wl_list_for_each(keyboard, &desktop->keyboards, link) {
        wlr_keyboard_set_keymap(keyboard->device, keymap);
    }
    xkb_keymap_unref(keymap);
}

static void new_input(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, new_input);
    struct wlr_input_device *device = data;
    if (device->type == WLR_INPUT_DEVICE_POINTER) {
        wlr_cursor_attach_input_device(desktop->cursor, device);
    }
    if (device->type == WLR_INPUT_DEVICE_KEYBOARD) {
        struct wlr_keyboard *wlr = wlr_keyboard_from_input_device(device);
        struct xkb_keymap *keymap = load_keymap(NULL);
        if (!keymap) {
            return;
        }
        wlr_keyboard_set_keymap(wlr, keymap);
        xkb_keymap_unref(keymap);
        wlr_keyboard_set_repeat_info(wlr, 25, 600);
        struct keyboard *keyboard = calloc(1, sizeof(*keyboard));
        keyboard->desktop = desktop;
        keyboard->device = wlr;
        wl_list_insert(&desktop->keyboards, &keyboard->link);
        subscribe(&wlr->events.key, &keyboard->key, keyboard_key);
        subscribe(&wlr->events.modifiers, &keyboard->modifiers, keyboard_modifiers);
        subscribe(&device->events.destroy, &keyboard->destroy, keyboard_destroy);
        wlr_seat_set_keyboard(desktop->seat, wlr);
    }
    uint32_t capabilities = WL_SEAT_CAPABILITY_POINTER;
    if (!wl_list_empty(&desktop->keyboards)) {
        capabilities |= WL_SEAT_CAPABILITY_KEYBOARD;
    }
    wlr_seat_set_capabilities(desktop->seat, capabilities);
}

static void pointer_motion(struct desktop *desktop, uint32_t time) {
    double x, y;
    struct wlr_scene_node *node = wlr_scene_node_at(&desktop->scene->tree.node,
        desktop->cursor->x, desktop->cursor->y, &x, &y);
    struct wlr_scene_surface *surface = NULL;
    if (node && node->type == WLR_SCENE_NODE_BUFFER) {
        surface = wlr_scene_surface_try_from_buffer(wlr_scene_buffer_from_node(node));
    }
    if (!surface) {
        wlr_cursor_set_xcursor(desktop->cursor, desktop->cursors, "default");
        wlr_seat_pointer_notify_clear_focus(desktop->seat);
        return;
    }
    wlr_seat_pointer_notify_enter(desktop->seat, surface->surface, x, y);
    wlr_seat_pointer_notify_motion(desktop->seat, time, x, y);
    for (struct wlr_scene_tree *parent = node->parent; parent; parent = parent->node.parent) {
        struct view *view = parent->node.data;
        if (view) {
            struct wlr_surface *focused = desktop->seat->keyboard_state.focused_surface;
            struct wlr_layer_surface_v1 *panel = focused ?
                wlr_layer_surface_v1_try_from_wlr_surface(focused) : NULL;
            if (!panel || panel->current.keyboard_interactive !=
                    ZWLR_LAYER_SURFACE_V1_KEYBOARD_INTERACTIVITY_EXCLUSIVE) {
                focus(desktop, view);
            }
            break;
        }
    }
}

static void cursor_motion(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, motion);
    struct wlr_pointer_motion_event *event = data;
    wlr_cursor_move(desktop->cursor, &event->pointer->base, event->delta_x, event->delta_y);
    pointer_motion(desktop, event->time_msec);
}

static void cursor_absolute(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, absolute);
    struct wlr_pointer_motion_absolute_event *event = data;
    wlr_cursor_warp_absolute(desktop->cursor, &event->pointer->base, event->x, event->y);
    pointer_motion(desktop, event->time_msec);
}

static void cursor_button(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, button);
    struct wlr_pointer_button_event *event = data;
    struct wlr_surface *surface = desktop->seat->pointer_state.focused_surface;
    if (!surface && event->button == BTN_RIGHT &&
            event->state == WL_POINTER_BUTTON_STATE_PRESSED) {
        launch("hemos-app desktop-pins");
        return;
    }
    if (surface && event->state == WL_POINTER_BUTTON_STATE_PRESSED) {
        struct wlr_layer_surface_v1 *panel = wlr_layer_surface_v1_try_from_wlr_surface(surface);
        if (panel && panel->current.keyboard_interactive ==
                ZWLR_LAYER_SURFACE_V1_KEYBOARD_INTERACTIVITY_ON_DEMAND) {
            enter_surface(desktop, surface);
        }
    }
    wlr_seat_pointer_notify_button(desktop->seat, event->time_msec, event->button, event->state);
}

static void cursor_axis(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, axis);
    struct wlr_pointer_axis_event *event = data;
    wlr_seat_pointer_notify_axis(desktop->seat, event->time_msec, event->orientation,
        event->delta, event->delta_discrete, event->source, event->relative_direction);
}

static void cursor_frame(struct wl_listener *listener, void *data) {
    (void)data;
    struct desktop *desktop = wl_container_of(listener, desktop, frame);
    wlr_seat_pointer_notify_frame(desktop->seat);
}

static void cursor_request(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, cursor_request);
    struct wlr_seat_pointer_request_set_cursor_event *event = data;
    if (event->seat_client == desktop->seat->pointer_state.focused_client) {
        wlr_cursor_set_surface(desktop->cursor, event->surface, event->hotspot_x, event->hotspot_y);
    }
}

static void cursor_shape(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, cursor_shape);
    struct wlr_cursor_shape_manager_v1_request_set_shape_event *event = data;
    if (event->seat_client == desktop->seat->pointer_state.focused_client) {
        wlr_cursor_set_xcursor(desktop->cursor, desktop->cursors, wlr_cursor_shape_v1_name(event->shape));
    }
}

static void selection_request(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, selection);
    struct wlr_seat_request_set_selection_event *event = data;
    wlr_seat_set_selection(desktop->seat, event->source, event->serial);
}

static void primary_request(struct wl_listener *listener, void *data) {
    struct desktop *desktop = wl_container_of(listener, desktop, primary);
    struct wlr_seat_request_set_primary_selection_event *event = data;
    wlr_seat_set_primary_selection(desktop->seat, event->source, event->serial);
}

struct decoration {
    struct wlr_xdg_toplevel_decoration_v1 *device;
    struct wl_listener request, commit, destroy;
};

static void decoration_request(struct wl_listener *listener, void *data) {
    (void)data;
    struct decoration *decoration = wl_container_of(listener, decoration, request);
    if (decoration->device->toplevel->base->initialized) {
        wlr_xdg_toplevel_decoration_v1_set_mode(decoration->device,
            WLR_XDG_TOPLEVEL_DECORATION_V1_MODE_SERVER_SIDE);
    }
}

static void decoration_commit(struct wl_listener *listener, void *data) {
    (void)data;
    struct decoration *decoration = wl_container_of(listener, decoration, commit);
    if (decoration->device->toplevel->base->initial_commit) {
        decoration_request(&decoration->request, NULL);
    }
}

static void decoration_destroy(struct wl_listener *listener, void *data) {
    (void)data;
    struct decoration *decoration = wl_container_of(listener, decoration, destroy);
    wl_list_remove(&decoration->request.link);
    wl_list_remove(&decoration->commit.link);
    wl_list_remove(&decoration->destroy.link);
    free(decoration);
}

static void new_decoration(struct wl_listener *listener, void *data) {
    (void)listener;
    struct decoration *decoration = calloc(1, sizeof(*decoration));
    decoration->device = data;
    subscribe(&decoration->device->events.request_mode, &decoration->request, decoration_request);
    subscribe(&decoration->device->toplevel->base->surface->events.commit,
        &decoration->commit, decoration_commit);
    subscribe(&decoration->device->events.destroy, &decoration->destroy, decoration_destroy);
    decoration_request(&decoration->request, NULL);
}

static int terminate(int signal_number, void *data) {
    (void)signal_number;
    wl_display_terminate(data);
    return 0;
}

static int workspace_request(int fd, uint32_t mask, void *data) {
    (void)mask;
    char value[128];
    ssize_t length = recv(fd, value, sizeof(value) - 1, MSG_TRUNC);
    if (length > 1 && length < (ssize_t)sizeof(value) && value[0] == 'r') {
        value[length] = '\0';
        set_resolution(data, value + 1);
    }
    if (length > 1 && length < (ssize_t)sizeof(value) && value[0] == 'k') {
        value[length] = '\0';
        set_keyboard_layout(data, value + 1);
    }
    if (length == 1 && value[0] == 'w') {
        reload_wallpaper(data);
    }
    if (length == 1 && value[0] >= '1' && value[0] < '1' + WORKSPACES) {
        switch_workspace(data, (unsigned)(value[0] - '1'), false);
    }
    return 0;
}

static bool workspace_address(struct sockaddr_un *address, const char *display) {
    const char *runtime = getenv("XDG_RUNTIME_DIR");
    if (!runtime || !display || strchr(display, '/')) {
        return false;
    }
    int length = snprintf(address->sun_path, sizeof(address->sun_path),
        "%s/%s.hemos", runtime, display);
    return length > 0 && (size_t)length < sizeof(address->sun_path);
}

static int send_request(const char *value) {
    struct sockaddr_un address = {.sun_family = AF_UNIX};
    if (!workspace_address(&address, getenv("WAYLAND_DISPLAY"))) {
        return EXIT_FAILURE;
    }
    int fd = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC, 0);
    if (fd < 0) {
        return EXIT_FAILURE;
    }
    size_t length = strlen(value);
    ssize_t sent = sendto(fd, value, length, MSG_DONTWAIT, (struct sockaddr *)&address, sizeof(address));
    close(fd);
    return sent == (ssize_t)length ? EXIT_SUCCESS : EXIT_FAILURE;
}

int main(int argc, char **argv) {
    if (argc == 3 && strcmp(argv[1], "--workspace") == 0) {
        if (strlen(argv[2]) != 1 || argv[2][0] < '1' || argv[2][0] >= '1' + WORKSPACES) {
            return EXIT_FAILURE;
        }
        return send_request(argv[2]);
    }
    if (argc == 3 && strcmp(argv[1], "--resolution") == 0) {
        char value[40];
        int length = snprintf(value, sizeof(value), "r%s", argv[2]);
        return length > 1 && (size_t)length < sizeof(value) ? send_request(value) : EXIT_FAILURE;
    }
    if (argc == 3 && strcmp(argv[1], "--keyboard") == 0) {
        char value[128];
        int length = snprintf(value, sizeof(value), "k%s", argv[2]);
        return length > 1 && (size_t)length < sizeof(value) ? send_request(value) : EXIT_FAILURE;
    }
    if (argc == 2 && strcmp(argv[1], "--reload-wallpaper") == 0) {
        return send_request("w");
    }
    if (argc > 2 || (argc == 2 && strcmp(argv[1], "--bare") != 0)) {
        fprintf(stderr, "usage: hemos-compositor [--bare]\n");
        return EXIT_FAILURE;
    }
    wlr_log_init(WLR_INFO, NULL);
    struct desktop desktop = {0};
    wl_list_init(&desktop.outputs);
    wl_list_init(&desktop.views);
    wl_list_init(&desktop.panels);
    wl_list_init(&desktop.keyboards);
    desktop.display = wl_display_create();
    if (!desktop.display) {
        return EXIT_FAILURE;
    }
    struct wl_event_loop *loop = wl_display_get_event_loop(desktop.display);
    struct wlr_backend *backend = wlr_backend_autocreate(loop, &desktop.session);
    if (!backend) {
        return EXIT_FAILURE;
    }
    desktop.renderer = wlr_renderer_autocreate(backend);
    if (!desktop.renderer && !getenv("WLR_RENDERER")) {
        // Virtual machines without 3D support have no usable EGL device.
        wlr_log(WLR_INFO, "No GPU renderer available, using software rendering");
        desktop.renderer = wlr_pixman_renderer_create();
    }
    if (!desktop.renderer || !wlr_renderer_init_wl_display(desktop.renderer, desktop.display)) {
        return EXIT_FAILURE;
    }
    desktop.allocator = wlr_allocator_autocreate(backend, desktop.renderer);
    if (!desktop.allocator) {
        return EXIT_FAILURE;
    }
    wlr_compositor_create(desktop.display, 6, desktop.renderer);
    wlr_subcompositor_create(desktop.display);
    wlr_data_device_manager_create(desktop.display);
    wlr_primary_selection_v1_device_manager_create(desktop.display);
    wlr_viewporter_create(desktop.display);
    wlr_screencopy_manager_v1_create(desktop.display);
    desktop.layout = wlr_output_layout_create(desktop.display);
    // Screenshot tools read each display's size and place from xdg-output.
    wlr_xdg_output_manager_v1_create(desktop.display, desktop.layout);
    desktop.scene = wlr_scene_create();
    desktop.scene_layout = wlr_scene_attach_output_layout(desktop.scene, desktop.layout);
    desktop.layers[0] = wlr_scene_tree_create(&desktop.scene->tree);
    desktop.layers[1] = wlr_scene_tree_create(&desktop.scene->tree);
    desktop.windows = wlr_scene_tree_create(&desktop.scene->tree);
    desktop.layers[2] = wlr_scene_tree_create(&desktop.scene->tree);
    desktop.layers[3] = wlr_scene_tree_create(&desktop.scene->tree);
    struct wlr_xdg_shell *shell = wlr_xdg_shell_create(desktop.display, 3);
    struct wlr_layer_shell_v1 *layer = wlr_layer_shell_v1_create(desktop.display, 5);
    struct wlr_xdg_decoration_manager_v1 *decorations =
        wlr_xdg_decoration_manager_v1_create(desktop.display);
    desktop.seat = wlr_seat_create(desktop.display, "seat0");
    desktop.cursor = wlr_cursor_create();
    desktop.cursors = wlr_xcursor_manager_create(NULL, 24);
    wlr_cursor_attach_output_layout(desktop.cursor, desktop.layout);
    wlr_cursor_set_xcursor(desktop.cursor, desktop.cursors, "default");
    struct wlr_cursor_shape_manager_v1 *shapes = wlr_cursor_shape_manager_v1_create(desktop.display, 1);
    subscribe(&backend->events.new_output, &desktop.new_output, new_output);
    subscribe(&backend->events.new_input, &desktop.new_input, new_input);
    subscribe(&shell->events.new_toplevel, &desktop.new_view, new_view);
    subscribe(&shell->events.new_popup, &desktop.new_popup, new_popup);
    subscribe(&layer->events.new_surface, &desktop.new_panel, new_panel);
    subscribe(&decorations->events.new_toplevel_decoration, &desktop.decoration, new_decoration);
    subscribe(&desktop.cursor->events.motion, &desktop.motion, cursor_motion);
    subscribe(&desktop.cursor->events.motion_absolute, &desktop.absolute, cursor_absolute);
    subscribe(&desktop.cursor->events.button, &desktop.button, cursor_button);
    subscribe(&desktop.cursor->events.axis, &desktop.axis, cursor_axis);
    subscribe(&desktop.cursor->events.frame, &desktop.frame, cursor_frame);
    subscribe(&desktop.seat->events.request_set_selection, &desktop.selection, selection_request);
    subscribe(&desktop.seat->events.request_set_primary_selection, &desktop.primary, primary_request);
    subscribe(&desktop.seat->events.request_set_cursor, &desktop.cursor_request, cursor_request);
    subscribe(&shapes->events.request_set_shape, &desktop.cursor_shape, cursor_shape);
    const char *display_name = wl_display_add_socket_auto(desktop.display);
    if (!display_name || !wlr_backend_start(backend)) {
        return EXIT_FAILURE;
    }
    desktop.letter_shortcuts = letter_shortcuts();
    setenv("WAYLAND_DISPLAY", display_name, 1);
    setenv("XDG_CURRENT_DESKTOP", "hemOS", 1);
    struct sockaddr_un control = {.sun_family = AF_UNIX};
    if (!workspace_address(&control, display_name)) {
        return EXIT_FAILURE;
    }
    int control_fd = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
    if (control_fd < 0) {
        return EXIT_FAILURE;
    }
    unlink(control.sun_path);
    if (bind(control_fd, (struct sockaddr *)&control, sizeof(control)) < 0) {
        perror("hemOS workspace socket");
        return EXIT_FAILURE;
    }
    snprintf(desktop.workspace_path, sizeof(desktop.workspace_path), "%s/%s.ws",
        getenv("XDG_RUNTIME_DIR"), display_name);
    setenv("HEMOS_WORKSPACE_STATE", desktop.workspace_path, 1);
    publish_workspace(&desktop);
    snprintf(desktop.display_path, sizeof(desktop.display_path), "%s/%s.outputs",
        getenv("XDG_RUNTIME_DIR"), display_name);
    setenv("HEMOS_DISPLAY_STATE", desktop.display_path, 1);
    publish_display(&desktop);
    struct wl_event_source *control_source = wl_event_loop_add_fd(loop, control_fd,
        WL_EVENT_READABLE, workspace_request, &desktop);
    unsetenv("DISPLAY");
    signal(SIGCHLD, SIG_IGN);
    wl_event_loop_add_signal(loop, SIGTERM, terminate, desktop.display);
    wl_event_loop_add_signal(loop, SIGINT, terminate, desktop.display);
    if (argc == 1) {
        launch("dbus-update-activation-environment --systemd WAYLAND_DISPLAY XDG_CURRENT_DESKTOP XDG_SESSION_TYPE");
        reload_wallpaper(&desktop);
        launch("hemos-bar");
        launch("hemos-app desktop-shortcuts");
        launch("hemos-app welcome");
    }
    wl_display_run(desktop.display);
    wl_event_source_remove(control_source);
    close(control_fd);
    unlink(control.sun_path);
    unlink(desktop.workspace_path);
    unlink(desktop.display_path);
    wl_display_destroy_clients(desktop.display);
    // wlroots aborts when an object is destroyed while something still listens to it.
    struct wl_listener *listeners[] = {
        &desktop.new_output, &desktop.new_input, &desktop.new_view, &desktop.new_popup,
        &desktop.new_panel, &desktop.decoration, &desktop.motion, &desktop.absolute,
        &desktop.button, &desktop.axis, &desktop.frame, &desktop.selection, &desktop.primary,
        &desktop.cursor_request, &desktop.cursor_shape,
    };
    for (size_t i = 0; i < sizeof(listeners) / sizeof(listeners[0]); ++i) {
        wl_list_remove(&listeners[i]->link);
    }
    wlr_backend_destroy(backend);
    wlr_scene_node_destroy(&desktop.scene->tree.node);
    if (desktop.wallpaper) {
        wlr_buffer_drop(desktop.wallpaper);
    }
    wlr_cursor_destroy(desktop.cursor);
    wlr_xcursor_manager_destroy(desktop.cursors);
    wlr_allocator_destroy(desktop.allocator);
    wlr_renderer_destroy(desktop.renderer);
    wl_display_destroy(desktop.display);
    return EXIT_SUCCESS;
}
