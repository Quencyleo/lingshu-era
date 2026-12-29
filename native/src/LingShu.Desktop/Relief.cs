namespace LingShu.Desktop;

sealed partial class Globe
{
    // Presentation only: the atlas still owns the terrain under the cursor.
    // High byte: water flag + seven bits of settlement light. RGB: daylight albedo.
    const int AtlasW = 1440, AtlasH = 720;
    readonly int[] albedo = new int[AtlasW * AtlasH];

    void BakeRelief(Atlas map)
    {
        int w = map.Columns, h = map.Rows;
        Land Sample(int x, int y) => map.Cells[Math.Clamp(y, 0, h - 1) * w + (x + w) % w];
        double N(double x, double y, int salt) => Atlas.Noise(x, y, salt + map.Seed);
        static double Limit(double a) => Math.Clamp(a, 0, 1);
        Parallel.For(0, AtlasH, y =>
        {
            double latitude = Math.Abs(2 * (y + .5) / AtlasH - 1);
            for (int x = 0; x < AtlasW; x++)
            {
                double grain = N(x * .77, y * .77, 36);
                double ridge = .5 - Math.Abs(N(x * .153, y * .22, 11) - .5);
                double fractal = .5 * N(x * .057, y * .055, 13) + .27 * N(x * .24, y * .24, 21) + .23 * grain;
                double u = (x + .5) * w / AtlasW - .5, v = (y + .5) * h / AtlasH - .5;
                int i = (int)Math.Floor(u), j = (int)Math.Floor(v);
                var cell = Sample((int)(u + .5), (int)(v + .5));
                double fx = Limit(u - i + (fractal - .5) * .76), fy = Limit(v - j + (ridge - .25) * .49);
                double coast = 0, forest = 0, desert = 0, rock = 0, ice = 0, river = 0;
                for (int k = 0; k < 4; k++)
                {
                    var s = Sample(i + (k & 1), j + (k >> 1));
                    if (s.Kind == Biome.Sea) continue;
                    double m = ((k & 1) == 0 ? 1 - fx : fx) * (k < 2 ? 1 - fy : fy);
                    coast += m;
                    if (s.Kind == Biome.Mountain) rock += m;
                    if (s.Kind == Biome.Forest) forest += m;
                    if (s.Kind == Biome.River) river += m;
                    if (s.Cover == 'd') desert += m;
                    if (s.Cover == 'i') ice += m;
                }
                bool sea = cell.Kind == Biome.Sea;
                double shelf = Limit(coast * 1.9);
                double r = 12 + fractal * 12, g = 44 + fractal * 32 + shelf * 93, b = 96 + fractal * 42 + shelf * 61;
                int light = 0;
                void Blend(double a, double red, double green, double blue)
                {
                    r += a * (red - r); g += a * (green - g); b += a * (blue - b);
                }
                if (!sea)
                {
                    double t = (fractal - .5) * 104 + (grain - .5) * 25;
                    Blend(1, 129 + t, 148 + .95 * t, 87 + .45 * t);
                    Blend(Limit(forest * 1.45), 36 + t, 101 + t, 70 + t * .7);
                    Blend(Limit(desert * 1.4), 209 + t, 169 + t, 107 + .65 * t);
                    double peak = 79 + 88 * ridge + t * 1.45;
                    Blend(Limit(1.25 * rock), peak, peak + 4, peak + 7);
                    Blend(Limit((fractal + ridge * .4 - .59) * 6) * rock, 210, 220, 224);
                    Blend(Limit(river * 2.8 - 1.44), 39, 143, 176);
                    Blend(ice, 182 + t, 203 + t, 218 + t);
                    double city = N(x * .126, y * .12, 82) + river * .28 - rock * .44 - desert * .2;
                    if (city > .52 && grain > .72) light = Math.Min(127, (int)((grain - .72) * 640 * city));
                }
                // Latitude belts sheared by two scales of turbulence, baked once per world.
                double a = x + N(x * .015, y * .014, 172) * 46;
                double c = y + N(x * .011, y * .018, 165) * 43 + 13 * Math.Sin(x * .026);
                double vapour = .55 * N(a * .013, c * .039, 420) + .27 * N(a * .04, c * .092, 467)
                    + .12 * N(x * .19, c * .17, 24) + .06 * grain;
                double cloud = Limit((vapour - .55) * 3.55) * .81;
                Blend(Limit((latitude - .86 + .07 * fractal) * 8), 172, 211, 233);
                Blend(cloud, 234, 245, 255);
                static int Byte(double n) => Math.Clamp((int)n, 0, 255);
                albedo[y * AtlasW + x] = ((sea ? 128 : light) << 24) | (Byte(r) << 16) | (Byte(g) << 8) | Byte(b);
            }
        });
    }

    int Illuminate(double x, double y, double z, double u, double v, int chartColor, double chart)
    {
        int rgb = albedo[(int)(v * AtlasH) * AtlasW + (int)(u * AtlasW)];
        double incidence = .48 * z + .55 * y - .72 * x;
        double day = Math.Clamp(incidence * 2.5 + .49, 0, 1);
        double diffuse = .12 + day * (.64 + incidence * .42);
        double edge = (1 - z) * (1 - z);
        double haze = edge * (.36 + .74 * day);
        double air = haze * edge * edge;
        double lamp = ((rgb >> 24) & 127) * (1 - day) * 1.8;
        double sun = Math.Max(0, z * .86 - x * .41 + y * .31);
        sun *= sun; sun *= sun; sun *= sun; sun *= sun;
        double glitter = rgb < 0 ? sun * sun * 83 : 0;
        double paper = Math.Clamp(.74 + z * .3 + .13 * y - x * .2, .57, 1.14);
        int Channel(int shift, double add)
        {
            double surface = ((rgb >> shift) & 255) * diffuse + add;
            return Math.Clamp((int)(surface + chart * (((chartColor >> shift) & 255) * paper - surface)), 0, 255);
        }
        int r = Channel(16, 2 + lamp + glitter + 24 * haze + 118 * air);
        int g = Channel(8, 6 + lamp * .64 + glitter + 118 * haze + 129 * air);
        int b = Channel(0, 14 + lamp * .22 + glitter + 181 * haze + 136 * air);
        return unchecked((int)0xff000000) | (r << 16) | (g << 8) | b;
    }
}
