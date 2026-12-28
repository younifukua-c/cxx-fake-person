#pragma once

// UE centimetres on the Dusk floor. Neither projection nor camera scale affects reach.
#if !defined(__clang__)
#include <cmath>
#endif

namespace Manor
{
struct Point
{
    float X = 0, Y = 0;
    constexpr Point operator+(Point B) const { return {X+B.X, Y+B.Y}; }
    constexpr Point operator-(Point B) const { return {X-B.X, Y-B.Y}; }
    constexpr Point operator*(float K) const { return {X*K, Y*K}; }
    float Length() const
    {
#if defined(__clang__)
        return __builtin_sqrtf(X*X + Y*Y);
#else
        return std::sqrt(X*X + Y*Y);
#endif
    }
    Point Unit() const { const float D = Length(); return D > .001f ? *this*(1.f/D) : Point{}; }
};

// Planar poses are in centimetres. Local samples belong to the fitted mesh,
// not to the person, task, save slot or world-space navigation graph.
struct Frame2
{
    Point Origin{}, X{1,0};
    constexpr Point Vector(Point V) const { return X*V.X+Point{-X.Y,X.X}*V.Y; }
    constexpr Point At(Point P) const { return Origin+Vector(P); }
    constexpr Frame2 Child(Point P,Point Axis) const { return {At(P),Vector(Axis)}; }
};

struct UseSite
{
    Point Stop,Look;
    constexpr UseSite In(const Frame2& Part) const { return {Part.At(Stop),Part.Vector(Look)}; }
};
// From the Dusk seat pan and the seated clip's farthest reach. Pull
// away from the edge along the chair axis, not along the world Y axis.
inline constexpr Point SeatForward{-.3207792f,-.947154f};
inline constexpr Point SeatDraw=SeatForward*(-28);
// Default transforms reproduce the original Dusk import in unbound tests.
// The controller replaces them with measured component poses after assembly.
struct Fittings
{
    Frame2 Dining{{672,619.76207f}}, Chair{Point{693.4f,698.51135f}+SeatDraw};
    Frame2 Lounge{{524,1073.67231f}}, Counter{}, Store{}, Sanitary{};
    constexpr Point Cup() const { return Dining.At({-16.8f,36.64793f}); }
    constexpr Point Serve() const { return Dining.At({-21.195f,72.12193f}); }
    constexpr UseSite Sit() const { return UseSite{SeatForward*(-56),SeatForward}.In(Chair); }
    constexpr UseSite Rest() const { return UseSite{{69,115.32769f},{0,-1}}.In(Lounge); }
    // The combined counter, storage and WC meshes were imported with a shared
    // zero pivot. Keep their calibration here, including the interaction side.
    constexpr Point BasinEdge() const { return Counter.At({715,431}); }
    constexpr Point Rinse() const { return Counter.At({726,485}); }
    constexpr Point Junction() const { return Sanitary.At({809,785}); }
};
inline constexpr Fittings Original{};
inline constexpr Point Table=Original.Cup(), TableStand=Original.Serve();
inline constexpr Point SeatPan=Original.Chair.Origin, MealSeat=Original.Sit().Stop;
inline constexpr Point DiningAisle=Original.Junction(), SofaSide=Original.Rest().Stop;
// The operable west leaf is between the hinge and the fixed east leaf.
// The old 1455/823 portal lies on the steps, well beyond the actual door.
inline constexpr Point Sill{1097,1326};
inline constexpr Point HandleInside{1070,1193};
inline constexpr Point HandleOutside{1118,1371};
inline constexpr Point Hall{816,1177};
inline constexpr Point Well{1422,1248};
inline constexpr Point Gate{1787,1522};
inline constexpr float TableHeight = 86.4f;
inline float Distance(Point A, Point B) { return (A-B).Length(); }
inline float Min(float A, float B) { return A < B ? A : B; }
inline float Max(float A, float B) { return A > B ? A : B; }

// The same frame locates the hinge, knob, threshold, swept leaf and passage.
// Dusk's west leaf swings into the hall. Keep the other leaf fixed.
struct Entry
{
    static constexpr Point Hinge{1044,1351};
    static constexpr float Width=116, Knob=104, HalfTrim=3, Radius=18;
    static constexpr float StepUp=19;
    // The cut at the east jamb is oblique. Clip long support samples to
    // the actual walking substep near it, not to a whole boot diameter.
    static constexpr float JambStep=1;
    static bool NearJamb(Point P) { return P.X>=1040 && P.X<=1190 && P.Y>=1170 && P.Y<=1370; }
    static constexpr float ApronDepth=44, ApronOffset=-12;
    static constexpr Point Along{.907959f,-.419058f};
    static float Depth(Point P);
    static float Across(Point P);
    static bool Threshold(Point P);
    static bool Swept(Point P);
};

// Borrowed scene queries live only for the owning session. An unbound
// session retains the offline fixture for rule and prior-save tests.
struct Survey
{
    const void* Owner=nullptr;
    bool (*Trace)(const void*,Point,Point)=nullptr;
    bool Swinging=false;
    bool Divided=false;
    float Gap[3]{};
    bool (*FurnitureAt)(const void*,Point)=nullptr;
    const Fittings* Mounted=nullptr;
    bool (*ArmClear)(const void*,Point,Point,float)=nullptr;
    const Fittings& Parts() const { return Mounted ? *Mounted : Original; }
};
inline constexpr Point DrainBoard=Original.BasinEdge();
inline constexpr Point KitchenStand=Original.Rinse();
inline constexpr float DrainHeight=72.8f;
inline constexpr float EastChairOffset=7;
inline constexpr Point NearChairOffset{-40,12};

bool Outside(Point P);
float Height(Point P);
bool Walkable(Point P, bool DoorOpen);
bool Clear(Point From, Point To, bool DoorOpen, Survey Map={});

// Return the next visible bend. The same query drives clicks, following and residents.
bool NextBend(Point From, Point To, bool DoorOpen, Point& Bend, Survey Map={});
}
