#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <xcb/xcb.h>

static xcb_atom_t atom(xcb_connection_t *c, const char *name) {
    xcb_intern_atom_reply_t *r = xcb_intern_atom_reply(c, xcb_intern_atom(c, 0, strlen(name), name), NULL);
    xcb_atom_t a = r ? r->atom : XCB_ATOM_NONE;
    free(r);
    return a;
}

int main(void) {
    xcb_connection_t *c = xcb_connect(NULL, NULL);
    if (!c || xcb_connection_has_error(c)) return 2;
    xcb_screen_t *screen = xcb_setup_roots_iterator(xcb_get_setup(c)).data;
    xcb_window_t win = xcb_generate_id(c);
    xcb_create_window(c, XCB_COPY_FROM_PARENT, win, screen->root, 0, 0, 1, 1, 0,
        XCB_WINDOW_CLASS_INPUT_OUTPUT, screen->root_visual, 0, NULL);
    xcb_atom_t clipboard = atom(c, "CLIPBOARD");
    xcb_atom_t utf8 = atom(c, "UTF8_STRING");
    xcb_atom_t prop = atom(c, "ASTRA_CLIP_READ");
    xcb_convert_selection(c, win, clipboard, utf8, prop, XCB_CURRENT_TIME);
    xcb_flush(c);
    for (int i = 0; i < 100; i++) {
        xcb_generic_event_t *ev = xcb_wait_for_event(c);
        if (!ev) break;
        int type = ev->response_type & 0x7f;
        if (type == XCB_SELECTION_NOTIFY) {
            xcb_selection_notify_event_t *sn = (xcb_selection_notify_event_t *)ev;
            free(ev);
            if (sn->property == XCB_ATOM_NONE) break;
            xcb_get_property_reply_t *pr = xcb_get_property_reply(c,
                xcb_get_property(c, 0, win, prop, XCB_GET_PROPERTY_TYPE_ANY, 0, 4096), NULL);
            if (pr) {
                int n = xcb_get_property_value_length(pr);
                fwrite(xcb_get_property_value(pr), 1, n, stdout);
                free(pr);
            }
            xcb_disconnect(c);
            return 0;
        }
        free(ev);
    }
    xcb_disconnect(c);
    return 3;
}
