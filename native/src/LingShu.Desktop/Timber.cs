namespace LingShu.Desktop;

// All dimensions are in plan space. The four connected arms meet at one mitred post.
sealed class Timber(Canvas d)
{
    void R(int x, int y, int w, int h, int c) => d.Fill(x, y, w, h, C(c));
    static readonly int[] boards = [0xad724a, 0xb27a4e, 0xb98354, 0xb0794b, 0xae734e, 0xbb8055];

    public void Boards(int x, int y, int seed, bool deck = false)
    {
        for (int row = 0; row < 6; row++)
        {
            int k = Atlas.Hash(x, row + y, seed), v = y + row * 8;
            R(x, v, 48, 8, deck ? 0x442c21 : 0x754534);
            R(x, v, 48, 7, deck ? 0x8d5a40 : boards[k % boards.Length]);
            R(x, v, 48, 1, deck ? 0xbb7e4b : 0xd69d6b);
            R(x + k % 16, v + 3, 14, 1, deck ? 0x744532 : 0xa26542);
            R(x + 27 + k % 9, v + 5, 10, 1, deck ? 0xb07043 : 0xc98a5b);
            if (k % 3 == 0)
            {
                int u = x + 8 + k % 31;
                R(u, v, 1, 7, 0x623527); R(u + 2, v + 2, 1, 1, 0xe6ad6b);
            }
        }
    }
    public void DeckRim(int x, int y, bool north, bool east, bool south, bool west)
    {
        for (int side = 0; side < 4; side++)
        {
            if (!(side switch { 0 => north, 1 => east, 2 => south, _ => west })) continue;
            void Edge(int off, int width, int c)
            {
                if (side % 2 == 0) R(x, y + (side == 0 ? off : 48 - off - width), 48, width, c);
                else R(x + (side == 3 ? off : 48 - off - width), y, width, 48, c);
            }
            Edge(0, 7, 0x211e27); Edge(1, 4, 0x43575b); Edge(2, 1, 0x92a598); Edge(5, 1, 0xe1a750);
            int px = x + (side == 1 ? 44 : side == 3 ? 1 : 22), py = y + (side == 2 ? 44 : side == 0 ? 1 : 22);
            R(px, py, 4, 4, 0x4a281d); R(px + 1, py, 2, 3, 0xffc65c);
        }
    }
    public void Wall(int x, int y, bool n, bool e, bool s, bool w)
    {
        // Run each stratum out to the edge of its connected neighbours. Shared end faces disappear.
        void Run(int r, int dy, int rgb)
        {
            int ax = w ? 24 : r, ay = n ? 24 : r;
            R(x - ax, y + dy - r, ax + (e ? 24 : r), 2 * r, rgb);
            R(x - r, y + dy - ay, 2 * r, ay + (s ? 24 : r), rgb);
        }
        Run(17, 5, 0x241e23);
        Run(16, 4, 0x4a3833);
        Run(16, 1, 0x876349);
        Run(16, 0, 0x29202a);
        Run(15, -2, 0x3b2826);
        Run(14, -2, 0xb5703e);
        Run(13, -2, 0xe0a461);
        Run(12, -2, 0x452b28);
        Run(10, -2, 0x1a2933);
        Run(9, -2, 0x446067);
        Run(7, -2, 0x587474);
        if (e || w)
        {
            int left = w ? 24 : 0, right = e ? 24 : 0;
            R(x - left, y - 10, left + right, 2, 0x87a498);
            R(x - left, y - 7, left + right, 1, 0x688685);
            R(x - left, y + 4, left + right, 2, 0x39575f);
            if (w) { R(x - 24, y - 11, 1, 18, 0x263541); R(x - 23, y - 9, 1, 14, 0x77948d); }
            if (e) R(x + 23, y - 12, 1, 20, 0x273b41);
        }
        if (n || s)
        {
            int top = n ? 24 : 0, bt = s ? 24 : 0;
            R(x - 8, y - top, 2, top + bt, 0x87a498); R(x - 5, y - top, 1, top + bt, 0x678382);
            R(x + 6, y - top, 2, top + bt, 0x364e56);
            if (n) { R(x - 9, y - 24, 18, 1, 0x223441); R(x - 8, y - 23, 16, 1, 0x839b90); }
            if (s) R(x - 9, y + 23, 18, 1, 0x273b41);
        }
        if (!(n && s && !w && !e) && !(w && e && !n && !s))
        {
            Post(x, y - 2);
        }
        else
        {
            if (e)
            {
                R(x - 2, y - 13, 4, 22, 0x354244); R(x - 1, y - 12, 2, 20, 0xb07846);
                R(x - 1, y - 12, 2, 3, 0xe4bd7d); R(x - 1, y + 5, 2, 2, 0x81502a);
            }
            else
            {
                R(x - 11, y - 4, 22, 4, 0x344348); R(x - 10, y - 3, 20, 2, 0xb47a41);
                R(x - 10, y - 3, 3, 2, 0xe8c57c);
            }
        }
    }
    void Post(int x, int y)
    {
        R(x - 16, y - 15, 32, 32, 0x221e25); R(x - 14, y - 16, 28, 33, 0x221e25);
        R(x - 14, y - 14, 28, 28, 0x9d623d); R(x - 14, y - 14, 28, 2, 0xf1b966); R(x - 14, y - 14, 2, 28, 0xd8924c);
        R(x - 12, y - 12, 24, 24, 0x412b25); R(x - 10, y - 10, 20, 20, 0x28444d);
        R(x - 9, y - 9, 18, 17, 0x496a69); R(x - 9, y - 9, 18, 2, 0x72908a);
        for (int k = -6; k <= 6; k++)
        {
            int r = 6 - Math.Abs(k);
            R(x - r, y + k, 2 * r + 1, 1, 0x2d3135);
            if (r >= 2) R(x - r + 1, y + k, 2 * r - 1, 1, 0xd59645);
            if (r >= 4) R(x - r + 3, y + k, 2 * r - 5, 1, 0xffdf8f);
        }
        foreach (int i in new[] { -1, 1 }) foreach (int j in new[] { -1, 1 }) R(x + 8 * i - 1, y + j * 8 - 1, 2, 2, 0xe0bd7d);
    }
    public void Door(int x, int y, bool vertical, bool open)
    {
        void Slat(int a, int b, int w, int h, int c)
        {
            if (vertical) R(x + b, y + a, h, w, c); else R(x + a, y + b, w, h, c);
        }
        Slat(-24, -19, 48, 38, 0x392921);
        for (int k = -17; k <= 16; k += 6)
        {
            Slat(-22, k, 44, 5, 0x966443);
            Slat(-22, k, 44, 1, 0xc68c53);
        }
        for (int side = 0; side < 2; side++)
        {
            int a = side == 0 ? -24 : 15;
            Slat(a, -17, 9, 35, 0x241f26); Slat(a + 1, -15, 7, 30, 0x9b5333);
            Slat(a + 2, -15, 2, 30, 0xe4a04e); Slat(a + 1, -6, 7, 12, 0x322728);
            Slat(a + 2, -5, 5, 10, 0x55706b); Slat(a + 3, -4, 3, 6, 0x9eae8c);
            if (open) continue;
            int u = side == 0 ? -16 : 0;
            Slat(u, -11, 16, 23, 0x301d20); Slat(u + 1, -10, 14, 19, 0x8d3422);
            Slat(u + 2, -9, 12, 15, 0xb9532c); Slat(u + 2, -9, 12, 2, 0xe68136);
            Slat(u + 3, -5, 10, 9, 0x702620); Slat(u + 4, -4, 8, 7, 0x963424);
            int k = side == 0 ? -6 : 3;
            Slat(k, -2, 4, 5, 0x452120); Slat(k, -3, 4, 4, 0xe7a848); Slat(k + 1, -3, 2, 2, 0xffde85);
        }
    }
}
