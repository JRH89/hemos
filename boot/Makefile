CC      := clang
LD      := ld.lld
CFLAGS  := --target=i386-none-elf -ffreestanding -fno-pic -fno-pie -nostdlib -mno-mmx -mno-sse -mno-sse2 -mgeneral-regs-only -O2 -Wall -Wextra -Werror
LDFLAGS := -m elf_i386 -T linker.ld

.PHONY: all clean qemu

all: build/hemos.elf

build:
	mkdir -p build

build/boot.o: boot.S | build
	$(CC) $(CFLAGS) -c boot.S -o build/boot.o

build/kmain.o: kmain.c | build
	$(CC) $(CFLAGS) -c kmain.c -o build/kmain.o

build/hemos.elf: build/boot.o build/kmain.o linker.ld
	$(LD) $(LDFLAGS) -o build/hemos.elf build/boot.o build/kmain.o

qemu: build/hemos.elf
	qemu-system-x86_64 -kernel build/hemos.elf -nographic -serial stdio -monitor none -no-reboot

clean:
	rm -rf build
