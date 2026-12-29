/* hemOS v0.1.0 — Bare-Metal Multiboot1 x86 Bootstrap */
.section .multiboot, "a"
.align 4
    .long 0x1BADB002              /* Multiboot1 magic */
    .long 0x00000000              /* flags */
    .long -(0x1BADB002 + 0)       /* checksum */

.section .bss
.align 16
stack_bottom:
    .skip 16384                   /* 16 KiB kernel stack */
stack_top:

.section .text
.global _start
.type _start, @function
_start:
    cli
    movl $stack_top, %esp
    xorl %ebp, %ebp
    pushl %ebx                    /* Multiboot info struct pointer */
    pushl %eax                    /* Multiboot magic (0x2BADB002) */
    call kmain

.halt_loop:
    cli
    hlt
    jmp .halt_loop
.size _start, . - _start
