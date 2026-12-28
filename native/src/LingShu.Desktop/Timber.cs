namespace LingShu.Desktop;

// Architectural sections in local 48-unit grid space. Built once per topology change.
sealed class Timber(Canvas d)
{
    const int dark = 0x261923, wine = 0x6a2721, cedar = 0xa33c25, brass = 0xe59b48, light = 0xffdb89;
    void R(int x, int y, int w, int h, int color) { if (w > 0 && h > 0) d.Fill(x, y, w, h, C(color)); }
    void Shade(int x, int y, int w, int h, int alpha) => d.Fill(x, y, w, h, C(0x130e1a, alpha));
    public void Boards(int x, int y, int seed)
    {
        int[] colors = [0xb67747, 0xac6741, 0xbf8152, 0xba7346, 0xa86543];
        for (int row = 0; row < 6; row++)
        {
            int k = Atlas.Hash(x, row + y, seed), v = y + row * 8;
            R(x, v, 48, 8, 0x673c2e); R(x, v, 48, 7, colors[k % 5]);
            R(x, v, 48, 1, 0xd0945e); R(x + k % 16, v + 3, 14, 1, 0x925338);
            R(x + 27 + k % 9, v + 5, 10, 1, 0xcb8856);
            if (k % 3 == 0) { int u = x + 8 + k % 31; R(u, v, 1, 7, 0x623527); R(u + 2, v + 2, 1, 1, 0xe6ad6b); }
        }
    }
    public void Foot(int x, int y, int width)
    {
        R(x - 2, y - 10, width + 4, 13, 0x251d25);
        for (int u = 0; u < width; u += 24)
        {
            int w = Math.Min(24, width - u);
            R(x + u, y - 8, w - 1, 9, 0x54515a); R(x + u, y - 7, w - 2, 6, 0x817973);
            R(x + u + 1, y - 6, w / 2, 2, 0x958e7f); R(x + u, y - 9, w - 1, 2, 0xb7aa91);
        }
        R(x - 3, y - 12, width + 6, 3, 0x403033); R(x - 2, y - 12, width + 4, 1, 0xe0b06e);
    }
    void Post(int x, int bottom, int h)
    {
        int y = bottom - h;
        R(x - 6, y, 13, h, dark); R(x - 4, y, 9, h - 3, wine); R(x - 4, y, 6, h - 5, cedar); R(x - 4, y, 2, h - 6, 0xdf6432);
        R(x - 7, y, 15, 6, dark); R(x - 6, y + 1, 13, 3, 0x934024); R(x - 5, y + 4, 11, 2, brass);
        R(x - 6, bottom - 10, 13, 4, dark); R(x - 5, bottom - 10, 11, 2, brass);
        R(x - 8, bottom - 6, 17, 7, dark); R(x - 7, bottom - 6, 15, 5, 0x5b5961);
        R(x - 6, bottom - 6, 12, 2, 0xb5aa90); R(x - 7, bottom - 3, 8, 2, 0x88817a);
    }
    // Projected hips get narrower toward the ridge. Curl the outer quarter of each eave.
    public void Roof(int x, int y, int w, int h, bool small = false)
    {
        int hip = Math.Min(w / 4, small ? 14 : 38), lift = small ? 6 : 13;
        int[] tile = [0x112633, 0x24505b, 0x32727a, 0x408787, 0x225265, 0x193a4b, 0x152d3e, 0x235263];
        int[] side = [0x112332, 0x1d3948, 0x2c5865, 0x2e616d, 0x1c394b, 0x1b3242, 0x112633, 0x204053];
        int n = Math.Max(6, w / 8);
        int Curl(int k) => (int)Math.Round(lift * Math.Pow(Math.Max(0, Math.Abs(k * 2d / w - 1) - .68) / .32, 2));
        for (int v = 0; v < h + 10; v++)
        {
            double t = Math.Min(1, v / (double)h);
            int inset = 2 * (int)Math.Round(hip * (1 - Math.Pow(t, 1.35)) * .5);
            int span = w - 2 * inset;
            for (int k = inset; k < w - inset; k += 2)
            {
                int u = k - inset;
                int rib = (int)(u * (double)n * 8 / span) % 8;
                int line = (int)(v * (1.3 - .36 * t));
                int segment = Math.Min(k, w - k);
                int py = y + v - Curl(k);
                int col = (segment < hip + 3 ? side : tile)[rib];
                if (line % 10 <= 1) col = rib < 3 ? 0x193746 : 0x112732;
                else if (line % 10 == 2 && rib >= 1 && rib <= 5) col = 0x599991;
                if (v > h * .76 && v < h - 1 && rib >= 2 && rib <= 3) col = 0x60a697;
                if (segment - inset < 4) col = segment - inset < 2 ? 0x181d2d : 0xbf8245;
                if (v >= h - 1)
                {
                    col = (v - h) switch
                    {
                        -1 => 0x162838,
                        0 => 0x68aaa1,
                        1 => 0x407575,
                        2 or 3 => rib <= 1 ? 0x131f30 : rib < 4 ? 0x63a39a : 0x225260,
                        4 => 0x142431,
                        5 => 0xcb7835,
                        6 => 0xf9c36a,
                        7 => 0x702d23,
                        _ => dark
                    };
                }
                R(x + k, py, 2, 1, col);
            }
        }
        for (int i = 0; i < n; i++)
        {
            int k = (int)((i + .5) * w / n);
            R(x + k - 2, y + h + 2 - Curl(k), 4, 3, 0x132d3a);
            R(x + k - 1, y + h + 2 - Curl(k), 2, 2, i % 4 == 0 ? 0xebaf58 : 0x72b6aa);
        }
        int a = x + hip - 4, b = x + w - hip + 4;
        R(a - 2, y - 7, b - a + 4, 11, 0x151e28); R(a, y - 6, b - a, 7, 0x235262);
        R(a, y - 5, b - a, 2, 0x78aba1); R(a, y - 2, b - a, 2, 0x183340);
        for (int p = a + 8; p < b - 3; p += 14) { R(p, y - 6, 2, 7, 0x0e2633); R(p + 2, y - 6, 1, 6, 0x49787a); }
        for (int op = 0; op < 2; op++)
        {
            int dir = op == 0 ? 1 : -1;
            int anchor = op == 0 ? a : b;
            for (int u = 0; u < 7; u++)
            {
                int py = y - (int)(u * u * .18);
                int px = anchor - dir * u * 2;
                R(px - 1, py - 7, 4, 10, dark); R(px, py - 6, 2, 7, brass); R(px, py - 6, 2, 2, light);
            }
            R(anchor - dir * 12, y - 17, 4, 6, dark); R(anchor - dir * 12 + 1, y - 16, 2, 4, 0xfada79);
            int end = op == 0 ? x : x + w - 2;
            for (int u = 0; u < 6; u++)
            {
                int px = end - dir * u, py = y + h - lift + 3 - u * 2;
                R(px - 2, py - 2, 5, 7, dark); R(px - 1, py - 1, 3, 4, 0xbc7139); R(px, py - 1, 1, 3, light);
            }
        }
        if (!small && w >= 160)
        {
            int mid = x + w / 2;
            for (int u = 0; u < 3; u++)
            {
                int px = mid + (u - 1) * 12, py = y - (u == 1 ? 11 : 6);
                R(px - 4, py, 9, 7, dark); R(px - 3, py + 1, 7, 4, 0xc68639); R(px - 2, py + 1, 4, 2, light);
            }
            for (int k = -6; k <= 6; k++)
            {
                int r = 6 - Math.Abs(k); R(mid - r, y - 12 + k, 2 * r + 1, 1, dark);
                if (r >= 2) R(mid - r + 1, y - 12 + k, 2 * r - 1, 1, 0xe8a74a);
                if (r >= 3) R(mid - r + 2, y - 12 + k, 2 * r - 3, 1, 0x4fd6bd);
                if (k < 0 && r >= 3) R(mid - 1, y - 12 + k, 2, 1, 0xe4fff3);
            }
        }
    }
    void Window(int x, int y, int h, bool bamboo)
    {
        R(x - 19, y, 38, h, dark); R(x - 17, y + 2, 34, h - 4, 0x90411e);
        R(x - 15, y + 3, 30, h - 7, 0xfcaf4a); R(x - 15, y + 3, 30, (h - 7) / 2, 0xffda85);
        R(x - 15, y + 3, 30, 2, 0xe19e48);
        for (int k = -15; k <= 15; k += 6) { R(x + k - 1, y + 2, 2, h - 5, 0x4c2321); }
        for (int k = 8; k < h - 4; k += 8) R(x - 15, y + k, 30, 2, 0x4c2321);
        if (bamboo && h > 22)
        {
            R(x - 15, y + 5, 30, 2, wine); R(x - 16, y + h - 8, 32, 2, wine);
            R(x - 1, y + 2, 2, h - 6, 0x652923);
        }
        R(x - 20, y + h - 3, 40, 4, dark); R(x - 19, y + h - 3, 38, 2, 0xc2773b);
    }
    public void Lantern(int x, int y)
    {
        d.Glow(x, y + 15, 25, C(0xffac3f, 88));
        R(x - 1, y, 2, 8, 0x704124); R(x - 5, y + 5, 10, 4, dark); R(x - 4, y + 5, 8, 2, brass);
        R(x - 6, y + 8, 12, 16, dark); R(x - 8, y + 11, 16, 10, dark);
        R(x - 5, y + 8, 10, 15, 0xb22820); R(x - 7, y + 11, 14, 10, 0xcf3221);
        R(x - 5, y + 10, 8, 11, 0xf05023); R(x - 3, y + 9, 5, 13, 0xff8229);
        R(x - 2, y + 10, 2, 9, 0xffdf70); R(x - 6, y + 12, 1, 6, 0xffbc49);
        R(x - 4, y + 23, 8, 2, brass); R(x - 4, y + 25, 8, 1, dark); R(x - 1, y + 26, 2, 6, 0xdc4422); R(x, y + 28, 1, 4, light);
    }
    void Gate(int x, int bottom, int h, bool open)
    {
        int y = bottom - h;
        R(x - 22, y, 44, h, dark); R(x - 19, y + 2, 38, h - 3, 0x341b1b);
        if (open)
        {
            for (int k = 0; k < 4; k++)
            {
                R(x - 13, bottom - 24 + k * 6, 26, 6, 0x51382c);
                R(x - 12, bottom - 23 + k * 6, 24, 4, k < 2 ? 0x876146 : 0xaf784a);
            }
        }
        int side = open ? 6 : 17;
        for (int op = 0; op < 2; op++)
        {
            int u = op == 0 ? x - 18 : x + 18 - side;
            R(u, y + 2, side, h - 4, 0x9c3323);
            R(u + 1, y + 3, side - 3, h - 9, 0xb84629);
            R(u + 1, y + 4, 2, h - 10, 0xd75f30);
            if (!open)
            {
                R(u + 3, y + 5, 11, h / 3, 0x361f22); R(u + 4, y + 6, 9, h / 3 - 2, 0xe7a34e);
                R(u + 8, y + 6, 2, h / 3 - 2, 0x592427); R(u + 4, y + 4 + h / 6, 9, 2, 0x592427);
                R(u + 3, bottom - h / 3, 11, h / 3 - 4, wine); R(u + 5, bottom - h / 3 + 2, 8, h / 3 - 8, cedar);
                int knob = x + (op == 0 ? -6 : 6);
                R(knob - 3, y + h / 2, 6, 7, dark); R(knob - 2, y + h / 2, 4, 5, brass); R(knob - 1, y + h / 2, 2, 2, light);
            }
        }
        for (int k = 0; k < 3; k++)
        {
            R(x - 20 - k * 2, bottom + k * 4, 40 + k * 4, 5, 0x32252b);
            R(x - 19 - k * 2, bottom + k * 4, 38 + k * 4, 3, 0x8e8980);
            R(x - 19 - k * 2, bottom + k * 4, 33 + k * 4, 1, 0xdcd0ae);
        }
    }
    public void Facade(int x, int bottom, int count, int height, Func<int, bool> door, bool cut = false)
    {
        int width = count * 48, y = bottom - height;
        R(x, y, width, height, dark); R(x + 2, y + 2, width - 4, height - 4, 0x783522);
        Foot(x, bottom, width);
        for (int i = 0; i < count; i++)
        {
            int mid = x + 24 + 48 * i;
            if (door(i)) { Gate(mid, bottom - 8, height - 10, cut); continue; }
            R(mid - 22, y + 3, 44, height - 16, 0xcca465);
            R(mid - 21, y + 4, 40, height - 18, 0xf3cd8e);
            R(mid - 21, y + 4, 40, 4, 0xb68754);
            R(mid - 22, bottom - 22, 44, 10, 0x592621);
            for (int n = 0; n < 7; n++) R(mid - 20 + n * 6, bottom - 20, 5, 8, 0x833a26);
            R(mid - 22, bottom - 23, 44, 2, 0xb4582e);
            if (height >= 43) Window(mid, y + 8, height - 30, i % 2 == 0);
            if (height >= 65)
            {
                R(mid - 22, y + 19, 44, 4, dark); R(mid - 20, y + 20, 40, 1, 0xbd6339);
                R(mid - 22, bottom - 29, 44, 5, 0x51231e); R(mid - 20, bottom - 28, 40, 2, 0x984927);
                Shade(mid - 20, y + 10, 40, 5, 75);
            }
        }
        R(x - 3, y - 2, width + 6, 10, dark); R(x - 2, y, width + 4, 5, wine);
        R(x - 2, y + 1, width + 4, 2, 0xd47638);
        for (int i = 0; i <= count; i++) Post(x + (i == 0 ? 5 : i == count ? width - 5 : i * 48), bottom - 2, height - 4);
        Shade(x, y + 5, width, 6, 82);
        for (int i = 0; i < count; i++) if (door(i) && height > 50)
        {
            int mid = x + 24 + i * 48;
            Lantern(mid - 28, y + 4); Lantern(mid + 28, y + 4);
        }
    }
    public void WineFlag(int x, int y)
    {
        R(x - 10, y, 21, 2, 0x492021); R(x - 9, y, 19, 1, brass);
        R(x - 8, y + 2, 17, 38, 0x3b1f21); R(x - 7, y + 2, 15, 36, 0xa32620);
        R(x - 6, y + 3, 13, 32, 0xd14727); R(x - 7, y + 33, 15, 2, 0xe6a151);
        for (int k = -6; k <= 6; k += 3) R(x + k, y + 36, 2, 5 + (k & 1), 0x9a2e21);
        d.Text("酒", x - 10, y + 7, 21, 21, 16, C(light), 1, true, true);
    }
    public void Sign(int mid, int y, string name)
    {
        int w = name.Length * 15 + 14;
        int x = mid - w / 2;
        R(x - 2, y - 2, w + 4, 26, dark); R(x, y, w, 22, 0xc48b48); R(x + 1, y + 1, w - 2, 20, 0x522623);
        R(x + 2, y + 2, w - 4, 18, 0x163841); R(x + 2, y + 2, w - 4, 1, 0x347276);
        d.Text(name, x, y, w, 22, 15, C(light), 1, true, true);
    }
    public void Upright(int x, int top, int bottom)
    {
        int length = bottom - top;
        if (length < 2) return;
        Shade(x + 8, top, 18, length, 72); Shade(x + 12, top, 7, length, 72);
        R(x - 13, top, 26, length, dark); R(x - 11, top, 22, length, 0x6f3327); R(x - 9, top, 16, length, 0xb35e35);
        R(x - 12, top, 3, length, 0xe1a158); R(x + 9, top, 3, length, 0x4d2022);
        R(x - 8, top, 16, length, 0x142733); R(x - 6, top, 12, length, 0x315a60); R(x - 5, top, 3, length, 0x68a29a);
        for (int v = top; v < bottom - 2; v += 10) { R(x - 7, v, 14, 2, 0x152631); R(x - 6, v + 2, 8, 1, 0x97b3a0); }
        for (int v = top + 20; v < bottom - 12; v += 48)
        {
            R(x - 14, v, 28, 8, dark); R(x - 12, v, 24, 5, wine); R(x - 12, v + 1, 24, 2, brass); R(x - 4, v - 1, 8, 7, 0x954c26); R(x - 2, v, 4, 4, light);
        }
    }
    public void Rail(int x, int y, int w)
    {
        Foot(x, y, w); R(x, y - 22, w, 10, 0x56271f); R(x, y - 21, w, 3, 0xa6532c);
        R(x - 2, y - 26, w + 4, 6, dark); R(x - 2, y - 26, w + 4, 2, 0xd3924a);
        for (int u = x + 4; u < x + w; u += 24)
        {
            R(u, y - 24, 13, 2, 0x2c4e51); R(u, y - 23, 10, 1, 0x719b89);
        }
        Post(x + 3, y - 2, 28); Post(x + w - 3, y - 2, 28);
    }
}
