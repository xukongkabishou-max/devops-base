#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <semaphore.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

enum { CHUNK = 4096 };

/* 堆上的单槽队列，由读取线程 T1 和发送线程 T3 共享。 */
struct Slot {
    sem_t empty;       /* 初值为 1。T1 取得许可后可以填入一批数据。 */
    sem_t full;        /* 初值为 0。T3 取得许可后可以发送这一批。 */
    size_t len;        /* 有效字节数。0 通知 T3 文件已读完。 */
    char bytes[CHUNK]; /* 文本字节直接存放在堆对象里。 */
};

static void fail(const char *operation)
{
    perror(operation);
    exit(EXIT_FAILURE);
}

static void check_thread(int error, const char *operation)
{
    /* pthread 接口直接返回错误码，把它交给 perror 输出。 */
    if (error != 0) {
        errno = error;
        fail(operation);
    }
}

static void wait_for(sem_t *permit)
{
    /* 等许可时若被信号打断，就重新等待。 */
    while (sem_wait(permit) == -1) {
        if (errno != EINTR)
            fail("sem_wait");
    }
}

static void post(sem_t *permit)
{
    if (sem_post(permit) == -1)
        fail("sem_post");
}

/* T1 是主线程。fd 和 slot 是它的函数参数，n 记录这次读取的结果。 */
static void read_file(int fd, struct Slot *slot)
{
    for (;;) {
        wait_for(&slot->empty);  /* 等 T3 发完上一批，才可覆盖缓冲区。 */
        ssize_t n;
        do {
            /* 请求内核读文件。若需要等磁盘，T1 可能在这里阻塞。 */
            n = read(fd, slot->bytes, sizeof slot->bytes);
        } while (n < 0 && errno == EINTR);
        if (n < 0)
            fail("read input");
        slot->len = (size_t)n;
        post(&slot->full);      /* 发布长度和数据，让 T3 可以取走。 */
        if (n == 0)
            return;            /* 长度为 0 的槽位是 PA 内部的结束通知。 */
    }
}

/* T3 有自己的函数调用现场，通过标准输出向管道写数据。 */
static void *send_to_pipe(void *arg)
{
    struct Slot *slot = arg;    /* 这个指针和 T1 的指针指向同一个堆对象。 */
    for (;;) {
        wait_for(&slot->full);
        size_t len = slot->len;
        if (len == 0)
            return NULL;
        size_t sent = 0;       /* write 可能只写出一部分，继续发送剩余字节。 */
        while (sent < len) {
            ssize_t n = write(STDOUT_FILENO, slot->bytes + sent, len - sent);
            if (n < 0 && errno == EINTR)
                continue;
            if (n <= 0)
                fail("write pipe");
            sent += (size_t)n;
        }
        post(&slot->empty);     /* 整批发完，把槽位交还给 T1。 */
    }
}

int main(int argc, char **argv)
{
    if (argc != 2) {
        fprintf(stderr, "Usage: %s input.txt\n", argv[0]);
        return EXIT_FAILURE;
    }
    int fd = open(argv[1], O_RDONLY);
    if (fd == -1)
        fail("open input");
    struct Slot *slot = malloc(sizeof *slot);
    if (slot == NULL)
        fail("malloc");
    if (sem_init(&slot->empty, 0, 1) == -1 || sem_init(&slot->full, 0, 0) == -1)
        fail("sem_init");

    /* 主线程读文件，新线程发送数据。两个线程共享 PA 的堆。 */
    pthread_t sender;
    check_thread(pthread_create(&sender, NULL, send_to_pipe, slot), "pthread_create");
    read_file(fd, slot);
    check_thread(pthread_join(sender, NULL), "pthread_join"); /* 等 T3 用完共享对象。 */

    sem_destroy(&slot->full);
    sem_destroy(&slot->empty);
    free(slot);
    close(fd);
    /* 关闭管道写端。写端全部关闭且剩余字节读完后，PB 会读到文件结束。 */
    if (close(STDOUT_FILENO) == -1)
        fail("close pipe");
    return EXIT_SUCCESS;
}
