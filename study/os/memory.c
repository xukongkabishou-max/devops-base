#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>

int global_num = 100;

static void test(void) {
    int a = 10;
    printf("test: a=%d\n", a);
}

static void *worker(void *arg) {
    int b = 20;
    const int *q = arg;
    printf("worker: %d\n", b + *q + global_num);
    return NULL;
}

int main(void) {
    int x = 30;
    int *p = malloc(sizeof *p);
    if (!p) return 1;
    *p = 40;
    pthread_t tid;
    if (pthread_create(&tid, NULL, worker, p)) {
        free(p);
        return 1;
    }
    test();
    if (pthread_join(tid, NULL)) return 1;
    printf("main: x=%d\n", x);
    free(p);
}
