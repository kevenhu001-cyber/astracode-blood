#include <stdint.h>

#if !defined(_WIN32)
#define _POSIX_C_SOURCE 200809L
#endif

#if defined(_WIN32)
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

uint64_t blood_astracode_exe_path(uint8_t *out, uint64_t cap) {
    wchar_t wbuf[32768];
    DWORD n = GetModuleFileNameW(NULL, wbuf, (DWORD)(sizeof(wbuf) / sizeof(wbuf[0])));
    if (n == 0 || n >= (DWORD)(sizeof(wbuf) / sizeof(wbuf[0]))) {
        return 0;
    }
    int needed = WideCharToMultiByte(CP_UTF8, 0, wbuf, (int)n, NULL, 0, NULL, NULL);
    if (needed <= 0 || (uint64_t)needed + 1u > cap) {
        return 0;
    }
    int written = WideCharToMultiByte(CP_UTF8, 0, wbuf, (int)n, (LPSTR)out, needed, NULL, NULL);
    if (written != needed) {
        return 0;
    }
    out[written] = 0;
    return (uint64_t)written;
}
#else
#include <limits.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#if defined(__APPLE__)
#include <mach-o/dyld.h>
#endif

uint64_t blood_astracode_exe_path(uint8_t *out, uint64_t cap) {
    char path[4096];
#if defined(__APPLE__)
    uint32_t size = (uint32_t)sizeof(path);
    if (_NSGetExecutablePath(path, &size) != 0) {
        return 0;
    }
    char resolved[4096];
    if (realpath(path, resolved) == NULL) {
        return 0;
    }
    size_t n = strlen(resolved);
    if (n + 1u > cap || cap == 0u) {
        return 0;
    }
    memcpy(out, resolved, n + 1u);
    return (uint64_t)n;
#else
    ssize_t n = readlink("/proc/self/exe", path, sizeof(path) - 1u);
    if (n < 0) {
        return 0;
    }
    path[n] = '\0';
    if ((uint64_t)n + 1u > cap) {
        return 0;
    }
    memcpy(out, path, (size_t)n + 1u);
    return (uint64_t)n;
#endif
}
#endif
