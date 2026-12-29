#pragma once
#include "ManorFloor.h"

// Cheap rejection before a reach. Positive results still require a free route,
// line of approach and a fitted animation. Distances are cm, forces are N.
namespace Manor
{
struct GripSpec
{
    float MassKg, Friction, MaxSqueeze, Opening;
    bool Hook=false;
    GripSpec Loaded(int Grams) const
    {
        auto Result=*this;
        Result.MassKg+=Grams/1000.f;
        return Result;
    }
};

enum class Access { Ready, OutOfReach, TooWide, NoGrip, Blocked };

struct ArmFit
{
    // Temporary Table rig uses the measured adult male envelope until its
    // replacement ships. Input is shoulder-to-wrist, hand span and palm width.
    float Arm, Hand, Palm, ShoulderZ, StartAge;
    float Reserve(int Day,double Fatigue) const
    {
        const float Years=StartAge+Max(0,float(Day-1))/365.f;
        const float Age=Max(0,Years-20)/50;
        return Max(0,1-.12f*Age*Age)*(1-.0036f*Min(100,Max(0,float(Fatigue))));
    }

    bool CanReach(float DistanceCm,int Day,double Fatigue) const
    {
        const float Extension=1-.25f*(1-Reserve(Day,Fatigue));
        return DistanceCm>=0 && DistanceCm<=(Arm+Hand)*Extension;
    }
    Access Test(const GripSpec& Grip,float DistanceCm,int Day,double Fatigue) const
    {
        if (!CanReach(DistanceCm,Day,Fatigue)) return Access::OutOfReach;
        if (!(Grip.Opening>0 && Grip.Opening<=Palm)) return Access::TooWide;
        const float Strength=Reserve(Day,Fatigue);
        // Same 9 cm ease-in lift as the fitted 56–91 contact interval.
        constexpr float LiftSeconds=35.f/60, Peak=9.81f+6*.09f/(LiftSeconds*LiftSeconds);
        const float Squeeze=Min(Grip.MaxSqueeze,Palm*3*Strength);
        const float Capacity=Grip.Hook ? Squeeze : 2*Squeeze*Grip.Friction;
        if (!(Grip.MassKg>0 && Grip.Friction>=0 && Capacity>=Grip.MassKg*Peak))
            return Access::NoGrip;
        return Access::Ready;
    }

    // Maximum contents, including any already in the vessel. Use the same
    // lift test for the final whole gram. Actual reach and visibility remain
    // mandatory at contact. No second strength formula for different tools.
    int PayloadGrams(const GripSpec& Empty,int Upper,int Day,double Fatigue) const
    {
        if (Upper<=0 || Test(Empty,0,Day,Fatigue)!=Access::Ready) return 0;
        const auto Fits=[&](int Load) { return Test(Empty.Loaded(Load),0,Day,Fatigue)==Access::Ready; };
        if (Fits(Upper)) return Upper;
        int Low=0,High=Upper;
        while (High-Low>1)
        {
            const int Mid=Low+(High-Low)/2;
            if (Fits(Mid)) Low=Mid;
            else High=Mid;
        }
        return Low;
    }
};

inline constexpr ArmFit AdultFit{27.40158f+26.16738f,16.85886f,6.32884f,137.86654f,45};
inline constexpr ArmFit TrialPlayer{AdultFit.Arm,AdultFit.Hand,AdultFit.Palm,AdultFit.ShoulderZ,20};
inline constexpr ArmFit SecondFit{25.83665f+24.48227f,16.33635f,6.00926f,128.03515f,45};

// Asset defaults for the trial, not measured friction or weight. The grasp
// spans the contact patch (handle, shaft, rim or paper edge), not the AABB.
inline constexpr GripSpec EnamelHandle{.35f,.35f,20,1.2f,true};
inline constexpr GripSpec ChinaRim{.46f,.38f,18,1.5f};
inline constexpr GripSpec PaperEdge{.04f,.3f,4,.6f};
inline constexpr GripSpec WoodPair{.02f,.4f,4,1.6f};
inline constexpr GripSpec WoodenShaft{.85f,.47f,21,3.2f};

inline Access CheckContact(const Survey& Scene,const ArmFit& Fit,int Day,double Fatigue,
    Point Feet,Point Target,float GripHeight,const GripSpec& Grip)
{
    // Bending can lower the shoulder, never raise it above standing height.
    // This is an upper bound, not a claim that a low pose was solved.
    const float Ground=Height(Feet);
    if (!(GripHeight>=Ground && Fit.ShoulderZ>0)) return Access::OutOfReach;
    const Point Stretch{Distance(Feet,Target),Max(0,GripHeight-Ground-Fit.ShoulderZ)};
    const Access FitResult=Fit.Test(Grip,Stretch.Length(),Day,Fatigue);
    if (FitResult!=Access::Ready) return FitResult;
    if (Scene.ArmClear && !Scene.ArmClear(Scene.Owner,Feet,Target,GripHeight)) return Access::Blocked;
    return Access::Ready;
}
}
