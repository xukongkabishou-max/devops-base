#define _DEFAULT_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int *p = mmap(NULL, sizeof *p,
        PROT_READ | PROT_WRITE,
        MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 1;
    *p = 40;

    pid_t child = fork();
    if (child < 0) return 1;
    if (child == 0) {
        *p = 42;
        _exit(0);
    }
    if (waitpid(child, NULL, 0) < 0) return 1;
    printf("A sees %d\n", *p);
    munmap(p, sizeof *p);
}
