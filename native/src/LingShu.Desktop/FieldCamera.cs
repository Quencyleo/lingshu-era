namespace LingShu.Desktop;

// A camera, not a map command. Even a partial-tile drag uses the same origin for
// terrain, dynamic actors, overlays, hover, building orders and right clicks.
sealed partial class View
{
    const int Middle = (Top + Bottom) / 2;
    int tile = 46;
    double focusX = 21, focusY = 15;
    int cx { get => (int)Math.Round(focusX); set => focusX = value; }
    int cy { get => (int)Math.Round(focusY); set => focusY = value; }
    int LeftEdge => Edge / 2 - (int)Math.Round((focusX + .5) * tile);
    int NorthEdge => Middle - (int)Math.Round((focusY + .5) * tile);
    int X(int i) => LeftEdge + i % W * tile + tile / 2;
    int Y(int i) => NorthEdge + i / W * tile + tile / 2;
    internal Point MapPoint(int i)
    {
        if (!InPerspective) return new(X(i), Y(i));
        var point = Rig.Project(i % W, i / W);
        return new((int)MathF.Round(point.X), (int)MathF.Round(point.Y));
    }
    internal int CellAt(int x, int y)
    {
        if (InPerspective) return PickWorld(x, y);
        if (x < 0 || x >= Edge || y < Top || y >= Bottom) return -1;
        int u = x - LeftEdge, v = y - NorthEdge;
        return (uint)u < W * tile && (uint)v < H * tile ? Pos(u / tile, v / tile) : -1;
    }
    bool OverMap(Point p) => Live && Rig.Area.Contains(p)
        && !(roofs && roofBox.Contains(p)) && !hits.Any(h => h.rect.Contains(p));

    void ClampCamera()
    {
        double rx = Math.Min(W * .5, Edge * .5 / tile), ry = Math.Min(H * .5, (Bottom - Top) * .5 / tile);
        focusX = Math.Clamp(focusX, rx - .5, W - rx - .5);
        focusY = Math.Clamp(focusY, ry - .5, H - ry - .5);
    }
    public void Pan(int dx, int dy)
    {
        var rig = Rig;
        focusX += dx * rig.Cos - dy * rig.Sin; focusY += dy * rig.Cos + dx * rig.Sin;
        silhouettes.Clear();
        ClampCamera();
    }
    public void Wheel(int delta) => Wheel(delta, new(Edge / 2, Middle));
    public void Wheel(int delta, Point p)
    {
        if (IsLanding) { Magnify(delta); return; }
        if (!OverMap(p) || delta == 0) return;
        int z = Math.Clamp(tile + Math.Sign(delta) * (tile < 60 ? 4 : 8), 26, 110);
        var anchor = Rig.Ground(p.X, p.Y);
        tile = z;
        var after = Rig.Ground(p.X, p.Y);
        if (anchor.X >= -.5f && anchor.X < W - .5f && anchor.Y >= -.5f && anchor.Y < H - .5f)
        {
            focusX += anchor.X - after.X; focusY += anchor.Y - after.Y;
        }
        silhouettes.Clear(); ClampCamera(); mouse = p;
    }
    Point? pressAt;
    Point previous;
    MouseButtons held;
    public bool Panning { get; private set; }
    public bool BeginMapDrag(Point p, MouseButtons button)
    {
        if (button is not (MouseButtons.Left or MouseButtons.Middle) || !OverMap(p)) return false;
        pressAt = previous = mouse = p; held = button; Panning = false;
        return true;
    }
    public bool MapDrag(Point p)
    {
        if (pressAt is not Point start) return false;
        if (!Live) { CancelMapDrag(); return false; }
        if (!Panning && Math.Abs(start.X - p.X) < 4 && Math.Abs(start.Y - p.Y) < 4) return true;
        Panning = true;
        int dx = previous.X - p.X, dy = previous.Y - p.Y;
        if (held == MouseButtons.Middle && !roofs && !world.Away && helm < 0)
            Orbit(-dx * .24f, -dy * .32f);
        else
        {
            var rig = Rig;
            var a = rig.Ground(previous.X, previous.Y);
            var b = rig.Ground(p.X, p.Y);
            if (tiltAngle < 64 && Math.Abs(a.X - b.X) < 12 && Math.Abs(a.Y - b.Y) < 12)
            {
                focusX += a.X - b.X; focusY += a.Y - b.Y;
            }
            else
            {
                focusX += (dx * rig.Cos - dy * rig.Sin) / rig.Size;
                focusY += (dy * rig.Cos + dx * rig.Sin) / rig.Size;
            }
            silhouettes.Clear(); ClampCamera();
        }
        previous = p; mouse = new(-1, -1);
        return true;
    }
    public void EndMapDrag(Point p, MouseButtons button)
    {
        if (pressAt is not Point start || button != held || !MapDrag(p)) return;
        bool tap = !Panning && held == MouseButtons.Left;
        CancelMapDrag();
        if (tap) { mouse = start; Click(false); }
        mouse = p;
    }
    public void CancelMapDrag() { pressAt = null; Panning = false; held = MouseButtons.None; }
    public void CameraStart()
    {
        Level(); page = ""; cx = 21; cy = 15; tile = 58;
    }
}
