CC ?= cc
PACKAGES = libpng wlroots-0.20 wayland-server xkbcommon
CPPFLAGS += -DWLR_USE_UNSTABLE -I. $(shell pkg-config --cflags $(PACKAGES))
CFLAGS ?= -O2
CFLAGS += -std=gnu11 -Wall -Wextra -Werror
LDLIBS += $(shell pkg-config --libs $(PACKAGES))

hemos-compositor: main.c wlr-layer-shell-unstable-v1-protocol.h
	$(CC) $(CPPFLAGS) $(CFLAGS) $(LDFLAGS) -o $@ main.c $(LDLIBS)

.PHONY: clean
clean:
	rm -f hemos-compositor
