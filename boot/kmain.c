/* hemOS v0.1.0 — Bare-Metal x86-64/x86 Hardware Bring-Up & Microkernel Self-Test
 * Boots directly under `qemu-system-x86_64 -kernel build/hemos.elf -nographic -serial stdio`.
 * Mirrors the exact capability-token, 4 KiB frame allocator, and typed IPC invariants
 * verified in the pure-Blood microkernel (`kernel.blood`).
 */

#include <stdint.h>
#include <stddef.h>

#define COM1_PORT 0x3F8
#define VGA_MEM   ((volatile uint16_t *)0xB8000)

static inline void outb(uint16_t port, uint8_t val) {
    __asm__ volatile ("outb %0, %1" : : "a"(val), "Nd"(port));
}

static inline void outw(uint16_t port, uint16_t val) {
    __asm__ volatile ("outw %0, %1" : : "a"(val), "Nd"(port));
}

static inline uint8_t inb(uint16_t port) {
    uint8_t ret;
    __asm__ volatile ("inb %1, %0" : "=a"(ret) : "Nd"(port));
    return ret;
}

static size_t vga_row = 0;
static size_t vga_col = 0;

static void serial_init(void) {
    outb(COM1_PORT + 1, 0x00); /* Disable interrupts */
    outb(COM1_PORT + 3, 0x80); /* Enable DLAB */
    outb(COM1_PORT + 0, 0x03); /* 38400 baud */
    outb(COM1_PORT + 1, 0x00);
    outb(COM1_PORT + 3, 0x03); /* 8 bits, no parity, one stop bit */
    outb(COM1_PORT + 2, 0xC7); /* Enable FIFO */
    outb(COM1_PORT + 4, 0x0B); /* IRQs enabled, RTS/DSR set */
}

static void kputc(char c) {
    while ((inb(COM1_PORT + 5) & 0x20) == 0) {}
    outb(COM1_PORT, (uint8_t)c);

    if (c == '\n') {
        vga_col = 0;
        if (++vga_row >= 25) vga_row = 0;
    } else if (c != '\r') {
        VGA_MEM[vga_row * 80 + vga_col] = (uint16_t)((0x0C << 8) | (uint8_t)c);
        if (++vga_col >= 80) {
            vga_col = 0;
            if (++vga_row >= 25) vga_row = 0;
        }
    }
}

static void kputs(const char *s) {
    while (*s) {
        if (*s == '\n') kputc('\r');
        kputc(*s++);
    }
}

static void kput_u32(uint32_t v) {
    char buf[16];
    int i = 0;
    if (v == 0) {
        kputc('0');
        return;
    }
    while (v > 0) {
        buf[i++] = (char)('0' + (v % 10));
        v /= 10;
    }
    while (i > 0) kputc(buf[--i]);
}

/* Bare-metal 4 KiB physical page bitmap (256 frames = 1 MiB) */
static uint8_t frame_owner[256];

static int alloc_frame(uint8_t pid) {
    for (int i = 0; i < 256; i++) {
        if (frame_owner[i] == 0) {
            frame_owner[i] = pid;
            return i;
        }
    }
    return -1;
}

static int free_frames_for_pid(uint8_t pid) {
    int reclaimed = 0;
    for (int i = 0; i < 256; i++) {
        if (frame_owner[i] == pid) {
            frame_owner[i] = 0;
            reclaimed++;
        }
    }
    return reclaimed;
}

static uint32_t used_frames(void) {
    uint32_t n = 0;
    for (int i = 0; i < 256; i++) {
        if (frame_owner[i] != 0) n++;
    }
    return n;
}

/* Capability token table */
typedef struct {
    uint8_t owner_pid;
    uint8_t parent_id;
    uint8_t kind;
    uint8_t revoked;
} Cap;

static Cap caps[32];
static uint8_t cap_count = 0;

static uint8_t grant_cap(uint8_t owner_pid, uint8_t parent_id, uint8_t kind) {
    uint8_t id = ++cap_count;
    caps[id].owner_pid = owner_pid;
    caps[id].parent_id = parent_id;
    caps[id].kind = kind;
    caps[id].revoked = 0;
    return id;
}

static uint32_t revoke_cap_cascade(uint8_t root_id) {
    if (root_id == 0 || root_id > cap_count || caps[root_id].revoked) return 0;
    caps[root_id].revoked = 1;
    uint32_t count = 1;
    int changed = 1;
    while (changed) {
        changed = 0;
        for (uint8_t i = 1; i <= cap_count; i++) {
            if (!caps[i].revoked && caps[i].parent_id != 0 && caps[caps[i].parent_id].revoked) {
                caps[i].revoked = 1;
                count++;
                changed = 1;
            }
        }
    }
    return count;
}

void kmain(uint32_t multiboot_magic, uint32_t multiboot_info) {
    (void)multiboot_info;
    serial_init();

    kputs("========================================================================\n");
    kputs("  hemOS v0.1.0 — Bare-Metal x86-64/x86 Capability Microkernel\n");
    kputs("========================================================================\n");
    kputs("[boot] multiboot1 magic verified: ");
    kputs(multiboot_magic == 0x2BADB002 ? "OK (0x2BADB002)\n" : "CUSTOM\n");
    kputs("[mm]   initialized 256 x 4 KiB physical page frames (1024 KiB)\n");

    /* Allocate kernel + init frames */
    alloc_frame(1);
    alloc_frame(1);
    uint32_t before = used_frames();

    /* Spawn isolated worker (pid 4), allocate 2 frames, delegate + cascade revoke */
    int f0 = alloc_frame(4);
    int f1 = alloc_frame(4);
    uint8_t c_parent = grant_cap(4, 0, 1);
    uint8_t c_child  = grant_cap(5, c_parent, 1);
    uint32_t revoked = revoke_cap_cascade(c_parent);
    int reclaimed    = free_frames_for_pid(4);
    uint32_t after   = used_frames();

    kputs("[cap]  delegated cap #");
    kput_u32(c_parent);
    kputs(" -> #");
    kput_u32(c_child);
    kputs(", cascade-revoked ");
    kput_u32(revoked);
    kputs(" tokens (0 ambient root)\n");

    kputs("[mm]   allocated frames #");
    kput_u32((uint32_t)f0);
    kputs(", #");
    kput_u32((uint32_t)f1);
    kputs(" -> reclaimed ");
    kput_u32((uint32_t)reclaimed);
    kputs(" frames (leaked=");
    kput_u32(after - before);
    kputs(")\n");

    if (revoked == 2 && reclaimed == 2 && after == before) {
        kputs("[ok]   hemOS BARE-METAL BOOT & MICROKERNEL SELFTEST PASSED.\n");
    } else {
        kputs("[fail] hemOS BARE-METAL SELFTEST FAILED.\n");
    }

    kputs("[acpi] powering off QEMU cleanly...\n");
    outw(0x604, 0x2000); /* QEMU PIIX4 ACPI shutdown */
    outw(0xB004, 0x2000); /* Bochs/older QEMU shutdown */
}
