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
    Point operator-(Point B) const { return {X-B.X, Y-B.Y}; }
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

inline constexpr Point Table{655.2f,656.41f};
inline constexpr Point TableStand{650.805f,691.884f};
// From the Dusk seat pan and the seated clip's farthest reach. Pull
// away from the edge along the chair axis, not along the world Y axis.
inline constexpr Point SeatForward{-.3207792f,-.947154f};
inline constexpr Point SeatDraw=SeatForward*(-28);
inline constexpr Point SeatPan=Point{693.4f,698.51135f}+SeatDraw;
inline constexpr Point MealSeat=SeatPan+SeatForward*(-56);
inline constexpr Point DiningAisle{809,785};
inline constexpr Point SofaSide{593,1189};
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
};
inline constexpr Point DrainBoard{715,431};
inline constexpr Point KitchenStand{726,485};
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
