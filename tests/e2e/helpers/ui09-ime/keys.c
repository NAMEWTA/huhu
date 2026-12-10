// Translate only the fixture's pinyin, candidate selection and submit keys.
// Inspect the actual connected X server and focused native window before every key.
#define _GNU_SOURCE
#include <X11/Xatom.h>
#include <X11/Xlib.h>
#include <X11/extensions/XTest.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static int owns_focus(Display *display, Window window) {
    int revert;
    Window focus;
    XGetInputFocus(display, &focus, &revert);
    while (focus != None && focus != PointerRoot) {
        if (focus == window) return 1;
        Window root, parent, *children = NULL;
        unsigned int count;
        if (!XQueryTree(display, focus, &root, &parent, &children, &count)) return 0;
        if (children) XFree(children);
        focus = parent;
    }
    return 0;
}

static int is_fixture_server(Display *display) {
    struct ucred peer;
    socklen_t size = sizeof(peer);
    if (getsockopt(ConnectionNumber(display), SOL_SOCKET, SO_PEERCRED, &peer, &size) || peer.uid != getuid()) return 0;
    char path[64], executable[4096];
    snprintf(path, sizeof(path), "/proc/%d/exe", peer.pid);
    ssize_t length = readlink(path, executable, sizeof(executable) - 1);
    if (length < 0) return 0;
    executable[length] = 0;
    if (strcmp(executable, "/usr/bin/Xvfb") != 0) return 0;
    // Require this invocation's fresh Xauthority, not another user's Xvfb.
    snprintf(path, sizeof(path), "/proc/%d/cmdline", peer.pid);
    FILE *args = fopen(path, "r");
    if (!args) return 0;
    int matched = 0;
    char *arg = NULL;
    size_t capacity = 0;
    while (getdelim(&arg, &capacity, 0, args) > 0) {
        if (strcmp(arg, "-auth") == 0 && getdelim(&arg, &capacity, 0, args) > 0) {
            matched = getenv("XAUTHORITY") && strcmp(arg, getenv("XAUTHORITY")) == 0;
            break;
        }
    }
    free(arg);
    fclose(args);
    return matched;
}

int main(int argc, char **argv) {
    if (argc != 4) return 2;
    Window window = strtoul(argv[1], NULL, 10);
    unsigned long pid = strtoul(argv[2], NULL, 10);
    const char *keys = argv[3];
    if (!window || !pid || (strcmp(keys, "nihao") && strcmp(keys, "space") && strcmp(keys, "Return"))) return 2;
    Display *display = XOpenDisplay(NULL);
    if (!display || !is_fixture_server(display)) {
        fputs("Refusing input outside the fixture Xvfb\n", stderr);
        return 1;
    }
    Atom type;
    int format;
    unsigned long count, remaining;
    unsigned char *value = NULL;
    if (XGetWindowProperty(display, window, XInternAtom(display, "_NET_WM_PID", False), 0, 1, False, XA_CARDINAL,
                           &type, &format, &count, &remaining, &value) != Success ||
        type != XA_CARDINAL || format != 32 || count != 1 || !value || *(unsigned long *)value != pid) {
        fputs("Electron native window PID mismatch\n", stderr);
        return 1;
    }
    XFree(value);
    int typing = strcmp(keys, "nihao") == 0;
    for (size_t i = 0; i < (typing ? strlen(keys) : 1); i++) {
        char letter[] = {keys[i], 0};
        KeyCode key = XKeysymToKeycode(display, XStringToKeysym(typing ? letter : keys));
        // Keep focus from moving between the identity check and this press/release pair.
        XGrabServer(display);
        if (!key || !owns_focus(display, window)) {
            fputs("Electron does not own keyboard focus\n", stderr);
            return 1;
        }
        if (!XTestFakeKeyEvent(display, key, True, 0) || !XTestFakeKeyEvent(display, key, False, 0)) return 1;
        XUngrabServer(display);
        XSync(display, False);
    }
    XCloseDisplay(display);
    return 0;
}
