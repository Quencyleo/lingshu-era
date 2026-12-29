using System.Numerics;
namespace LingShu.Desktop;

// Angular coordinates on the celestial layer, independent of the settlement.
// The observer's position, height and direction live only in OrbitCamera.
readonly record struct SkyLens
{
    public float Horizon => 646;
    public Vector3 Sun => new(823, 318, 94);
    public Vector3 Luna => Sun + new Vector3(-548, 276, 0);
}
