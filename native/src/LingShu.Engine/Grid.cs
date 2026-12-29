namespace LingShu.Engine;

// All searches are cardinal, bounded by the cell count, and reuse their scratch space.
public sealed class Grid(int width, int height)
{
    readonly int[] q = new int[width * height], came = new int[width * height];
    public int W => width;
    public int H => height;
    public int N => width * height;
    public bool Has(int i) => (uint)i < (uint)N;
    public int At(int x, int y) => (uint)x < (uint)W && (uint)y < (uint)H ? y * W + x : -1;
    public int Dist(int i, int j) => Math.Abs(i % W - j % W) + Math.Abs(i / W - j / W);
    public int Near(int i, int k) => k switch { 0 => i % W > 0 ? i - 1 : -1, 1 => i % W < W - 1 ? i + 1 : -1, 2 => i - W, _ => i + W };
    public int Next(int start, int goal, Func<int, bool> pass, int range = 0)
    {
        if (!Has(start) || !Has(goal)) return -1;
        if (Dist(start, goal) <= range) return start;
        Array.Fill(came, -1); came[start] = start;
        int n = 1; q[0] = start;
        for (int a = 0; a < n; a++)
        {
            int u = q[a];
            for (int k = 0; k < 4; k++)
            {
                int v = Near(u, k);
                if (!Has(v) || came[v] != -1 || !pass(v)) continue;
                came[v] = u;
                if (Dist(v, goal) <= range)
                {
                    while (came[v] != start) v = came[v];
                    return v;
                }
                q[n++] = v;
            }
        }
        return -1;
    }
    // Region 0 = open sky, -1 = boundary. Each other id denotes one enclosed interior.
    public int[] Rooms(Func<int, bool> barrier)
    {
        var ids = new int[N]; var next = 1;
        Array.Fill(ids, -2);
        for (int i = 0; i < N; i++)
        {
            if (ids[i] != -2) continue;
            if (barrier(i)) { ids[i] = -1; continue; }
            int n = 1; q[0] = i; ids[i] = next;
            bool open = false;
            for (int a = 0; a < n; a++) for (int k = 0; k < 4; k++)
            {
                int v = Near(q[a], k);
                if (!Has(v)) { open = true; continue; }
                if (ids[v] != -2) continue;
                if (barrier(v)) { ids[v] = -1; continue; }
                ids[v] = next; q[n++] = v;
            }
            if (open) for (int k = 0; k < n; k++) ids[q[k]] = 0;
            else next++;
        }
        return ids;
    }
}

public static class Disk
{
    public static void Commit(string path, string payload, Func<string, bool>? canRestore = null)
    {
        bool exists = File.Exists(path);
        string? backup = path + ".bak";
        if (exists)
        {
            string previous = File.ReadAllText(path);
            // Closing the window after an autosave must not evict a distinct, restorable generation.
            if (previous == payload) return;
            if (canRestore != null && !canRestore(previous)) backup = null;
        }
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var s = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                s.Write(System.Text.Encoding.UTF8.GetBytes(payload)); s.Flush(true);
            }
            if (exists) File.Replace(temp, path, backup);
            else File.Move(temp, path);
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }
}
