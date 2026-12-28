namespace LingShu.Game;

public sealed partial class Atlas
{
    // Reserved for this version of the data-only world pack. Procedural seed/slot numbering stays unchanged.
    public const int EarthSeed = -240120, EarthWidth = 240, EarthHeight = 120;
    public bool IsEarth => Seed == EarthSeed;
    // Natural satellites belong to a world, never to its constructed orbital facilities.
    public IReadOnlyList<string> Moons => IsEarth ? EarthMoons : Array.Empty<string>();
    static readonly IReadOnlyList<string> EarthMoons = Array.AsReadOnly(new[] { "月球" });
    public static int SiteCount(int seed) => seed == EarthSeed ? EarthWidth * EarthHeight : W * H;
    static readonly Lazy<string[]?> earth = new(LoadGrid);
    public static bool HasEarth => earth.Value != null;

    static string[]? LoadGrid()
    {
        var file = new FileInfo(Path.Combine(AppContext.BaseDirectory, "worlds", "earth-v1.map"));
        try
        {
#if NETSTANDARD2_1
            using var stream = typeof(Atlas).Assembly.GetManifestResourceStream("worlds/earth-v1.map");
            if (stream == null || stream.Length > 65536) return null;
            using var source = new StreamReader(stream);
            var lines = source.ReadToEnd().Replace("\r", "").TrimEnd('\n').Split('\n');
#else
            if (!file.Exists || file.Length > 65536) return null;
            var lines = File.ReadAllLines(file.FullName);
#endif
            if (lines.Length != EarthHeight + 1 || lines[0] != "LS-EARTH-1 240 120") return null;
            var rows = lines[1..];
            if (rows.Any(row => row.Length != EarthWidth || row.Any(c => !"~.^rfdi".Contains(c))) ||
                !rows.Any(r => r.Contains('r'))) return null;
            return rows;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }
    public double Longitude(int cell) => (cell % Columns + .5) * 360 / Columns - 180;
    public double Latitude(int cell) => 90 - (cell / Columns + .5) * 180 / Rows;
    double Distance(int cell, double east, double north)
    {
        const double rad = Math.PI / 180;
        double lat = Latitude(cell) * rad;
        return 1 - (Math.Sin(lat) * Math.Sin(north * rad) + Math.Cos(lat) * Math.Cos(north * rad) * Math.Cos((Longitude(cell) - east) * rad));
    }
    public int Near(Biome kind, double east, double north, int nation = -1) =>
        Enumerable.Range(0, Cells.Length).Where(i => Cells[i].Kind != Biome.Sea)
        .MinBy(i => (Cells[i].Kind == kind ? 0 : 10) + (nation < 0 || Cells[i].Nation == nation ? 0 : 3) + Distance(i, east, north));

    Land[] ReadEarth()
    {
        var rows = earth.Value ?? throw new InvalidDataException("缺少地球地图包 worlds/earth-v1.map");
        var land = new Land[Columns * Rows];
        for (int i = 0; i < land.Length; i++)
        {
            int x = i % Columns, y = i / Columns;
            char code = rows[y][x];
            double n = Noise(x / 5d, y / 5d, Seed);
            // Fictional trading spheres, not modern boundaries.
            double east = Distance(i, 115, 31) + n * .06, west = Distance(i, 55, 39), far = Distance(i, -76, 7);
            int nation = east < west && east < far ? 0 : west < far ? 1 : 2;
            var b = code switch { '~' => Biome.Sea, '^' or 'i' => Biome.Mountain, 'f' => Biome.Forest, 'r' => Biome.River, _ => Biome.Plain };
            double elevation = b == Biome.Sea ? n * .2 : b == Biome.Mountain ? .72 + n * .25 : .28 + n * .34;
            double rain = code switch { 'd' => .05, 'f' => .85, 'r' => .65, 'i' => .1, _ => .24 + n * .25 };
            land[i] = new(b, nation, elevation, rain, code);
        }
        return land;
    }
}
