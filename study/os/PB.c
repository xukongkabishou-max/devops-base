#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

enum { CHUNK = 4096 };

/* T2 是 PB 的主线程。它从管道拿到字节，再统计其中的换行符。 */
int main(void)
{
    /* buf 是局部指针，指向 PB 自己的堆缓冲区。 */
    char *buf = malloc(CHUNK);
    if (buf == NULL) {
        perror("malloc");
        return EXIT_FAILURE;
    }

    size_t lines = 0;           /* 在多次 read 之间保留的累计值。 */
    for (;;) {
        /* Shell 把标准输入接到管道读端，内核把读到的字节交给 buf。 */
        ssize_t n = read(STDIN_FILENO, buf, CHUNK);
        if (n < 0 && errno == EINTR)
            continue;
        if (n < 0) {
            perror("read pipe");
            free(buf);
            return EXIT_FAILURE;
        }
        if (n == 0)            /* 管道已读空，所有写端也已关闭。 */
            break;
        /* 一次读取可以跨越多行，只检查这次实际收到的 n 个字节。 */
        for (ssize_t i = 0; i < n; ++i) {
            if (buf[i] == '\n')
                ++lines;
        }
    }
    free(buf);
    if (printf("%zu\n", lines) < 0 || fflush(stdout) == EOF) {
        perror("print count");
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}
