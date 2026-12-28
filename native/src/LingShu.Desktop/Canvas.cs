global using LingShu.Game;
global using static LingShu.Game.Valley;
global using static LingShu.Desktop.Ink;
global using System.Drawing.Drawing2D;
global using System.Drawing.Imaging;
namespace LingShu.Desktop;

static class Ink
{
    public const int Width = 1440, Height = 900, Edge = 1080, Top = 72, Bottom = 774;
    public static Color C(int x, int a = 255) => Color.FromArgb(a, (x >> 16) & 255, (x >> 8) & 255, x & 255);
    public static readonly Color Black = C(0x0c191f), JadePanel = C(0x14292e), Ledge = C(0x243e40), Dim = C(0x9ab2ab),
        White = C(0xf6eed7), Gold = C(0xefc985), Mint = C(0x80ddbc), Red = C(0xff9876), Line = C(0x41605b), Blue = C(0x9fcee7);
    public static readonly Color[] Polity = [Mint, Blue, Red];
    public static readonly string[] Icons = ["i_rice", "i_wood", "stone", "i_spirit_stone", "i_bloodginseng", "i_spirit_wine", "i_relic_dynasty_coin"];
}
sealed class Canvas : IDisposable
{
    public Graphics G = null!;
    readonly Dictionary<string, Bitmap> art = new();
    readonly Dictionary<(int, bool, bool), Font> fonts = new();
    readonly Dictionary<int, SolidBrush> brushes = new();
    readonly Dictionary<(int, float), Pen> pens = new();
    readonly StringFormat[] formats = Enumerable.Range(0, 3).Select(k => new StringFormat()
    {
        Alignment = (StringAlignment)k,
        LineAlignment = StringAlignment.Center,
        FormatFlags = StringFormatFlags.NoWrap,
        Trimming = StringTrimming.EllipsisCharacter
    }).ToArray();
    public void Begin(Graphics g)
    {
        G = g; g.InterpolationMode = InterpolationMode.NearestNeighbor; g.PixelOffsetMode = PixelOffsetMode.Half;
        g.SmoothingMode = SmoothingMode.None; g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
    }
    public Bitmap Image(string id)
    {
        if (!art.TryGetValue(id, out var b))
        {
            using var s = typeof(Canvas).Assembly.GetManifestResourceStream("art/" + id + ".png") ?? throw new Exception("asset " + id);
            using var src = new Bitmap(s); b = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppPArgb);
            using var g = Graphics.FromImage(b); g.DrawImageUnscaled(src, 0, 0); art[id] = b;
        }
        return b;
    }
    public SolidBrush Brush(Color c)
    {
        int id = c.ToArgb(); if (!brushes.TryGetValue(id, out var b)) brushes[id] = b = new(c); return b;
    }
    public Pen Pen(Color c, float size = 1)
    {
        var k = (c.ToArgb(), size); if (!pens.TryGetValue(k, out var b)) pens[k] = b = new(c, size); return b;
    }
    public Font Font(int px, bool bold = false, bool title = false)
    {
        var key = (px, bold, title);
        if (!fonts.TryGetValue(key, out var f)) fonts[key] = f = new Font(title ? "KaiTi" : "Microsoft YaHei UI", px, bold ? FontStyle.Bold : FontStyle.Regular, GraphicsUnit.Pixel);
        return f;
    }
    public void Text(string text, int x, int y, int w, int h, int px, Color c, int align = 0, bool bold = false, bool title = false)
    {
        if (w <= 0 || h <= 0) return; G.DrawString(text, Font(px, bold, title), Brush(c), new RectangleF(x, y, w, h), formats[align]);
    }
    public void Para(string text, int x, int y, int w, int h, int px, Color c)
    {
        G.DrawString(text, Font(px), Brush(c), new RectangleF(x, y, w, h));
    }
    public void Fill(int x, int y, int w, int h, Color color) => G.FillRectangle(Brush(color), x, y, w, h);
    public void Frame(int x, int y, int w, int h, Color color, int size = 1) => G.DrawRectangle(Pen(color, size), x, y, w - 1, h - 1);
    public void Oval(int x, int y, int w, int h, Color color) => G.FillEllipse(Brush(color), x, y, w, h);
    public void Rule(int x, int y, int ex, int ey, Color color, int size = 1) => G.DrawLine(Pen(color, size), x, y, ex, ey);
    public void Draw(string key, int x, int y, int w, int h) => G.DrawImage(Image(key), x, y, w, h);
    public void Sprite(string key, int x, int y, int w)
    {
        var b = Image(key); int h = b.Height * w / b.Width;
        G.DrawImage(b, x - w / 2, y - h, w, h);
    }
    public void Bar(int x, int y, int w, int h, int n, int max, Color color)
    {
        Fill(x, y, w, h, C(0x07171b, 205)); Fill(x, y, Math.Clamp(n * w / max, 0, w), h, color);
    }
    public void Trim(int x, int y, int w, int h, Color c)
    {
        Frame(x, y, w, h, c);
        for (int k = 0; k < 4; k++)
        {
            int a = (k & 1) == 0 ? x : x + w - 1, b = k < 2 ? y : y + h - 1;
            int dx = a == x ? 1 : -1, dy = b == y ? 1 : -1;
            Rule(a, b, a + dx * 11, b, Gold, 2); Rule(a, b, a, b + dy * 11, Gold, 2);
        }
    }
    public void Glow(int x, int y, int r, Color color)
    {
        using var path = new GraphicsPath(); path.AddEllipse(x - r, y - r, r * 2, r * 2);
        using var brush = new PathGradientBrush(path) { CenterColor = color, SurroundColors = [Color.FromArgb(0, color)] };
        G.FillEllipse(brush, x - r, y - r, r * 2, r * 2);
    }
    public void Dispose()
    {
        foreach (IDisposable d in art.Values.Cast<IDisposable>().Concat(fonts.Values).Concat(brushes.Values).Concat(pens.Values).Concat(formats)) d.Dispose();
    }
}
