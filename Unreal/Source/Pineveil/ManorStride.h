#pragma once
#include "ManorSession.h"

// Dusk Table_9106952c0a25, centimetres at scale .88. Subtract the imported
// root trajectory so that footsteps follow real travel, never clip time.
namespace Manor
{
// Transient motion of one N01 capsule. Sample at the movement boundary,
// never in a draw call: interaction may redraw twice, visibility may skip it.
struct GroundMotion
{
    float WalkCm=0;
    float StillSeconds=0;
    Point Direction{};

    void Track(Walker& Body,Point At,bool Stopped,float Seconds)
    {
        const auto By=At-Body.Feet;
        Body.Moving=false;
        Body.Move(By);
        if (Body.Moving)
        {
            WalkCm+=By.Length();
            Direction=Body.Facing;
            StillSeconds=0;
        }
        // Keep the last sample across a repeated tick, but never keep
        // playing a half stride against a wall on velocity alone.
        else if (Stopped || (StillSeconds+=Seconds)>=.1f)
        {
            WalkCm=0;
            StillSeconds=0;
        }
    }

    // The last displacement can coincide with a new look target. Preserve
    // that stride's direction without delaying perception or changing the route.
    Walker ForPose(Walker Body) const
    {
        Body.Travel=WalkCm;
        Body.Moving=WalkCm>0;
        if (Body.Moving) Body.Facing=Direction;
        return Body;
    }
};

struct Sample { float Cm, Frame, X, Y, Yaw; };
inline Sample Pose(const Walker& Body, bool Carrying)
{
    if (!Body.Moving)
        return Carrying ? Sample{0,115,-91.958444f,-107.033981f,-208.739141f} : Sample{0,72,-91.958444f,-107.033981f,-208.595034f};
    constexpr Sample Stride[]={
        {0.000000f,6.000000f,0.000000f,26.358289f,-131.780294f},
        {0.929657f,7.000000f,-0.209034f,26.003870f,-128.591759f},
        {2.252469f,8.000000f,-0.731620f,25.117828f,-126.307072f},
        {4.004958f,9.000000f,-1.567757f,23.700161f,-124.670026f},
        {6.198350f,10.000000f,-2.717445f,21.750870f,-123.497025f},
        {8.833475f,11.000000f,-4.180685f,19.269951f,-122.656540f},
        {11.940929f,12.000000f,-5.957476f,16.257409f,-122.054300f},
        {15.603239f,13.000000f,-8.047818f,12.713243f,-121.622779f},
        {19.810945f,14.000000f,-10.406735f,8.713707f,-121.313581f},
        {24.017362f,15.000000f,-12.793784f,4.666476f,-121.092031f},
        {28.254540f,16.000000f,-15.178801f,0.622688f,-120.933283f},
        {32.461717f,17.000000f,-17.561748f,-3.417591f,-120.819534f},
        {36.599931f,18.000000f,-19.942609f,-7.454329f,-120.738030f},
        {40.665671f,19.000000f,-22.321371f,-11.487512f,-120.679630f},
        {44.688552f,20.000000f,-24.698033f,-15.517134f,-120.637787f},
        {48.717839f,21.000000f,-27.072594f,-19.543193f,-120.607802f},
        {52.803648f,22.000000f,-29.445052f,-23.565690f,-120.586318f},
        {56.978562f,23.000000f,-31.815412f,-27.584624f,-120.570924f},
        {61.239877f,24.000000f,-34.183673f,-31.600001f,-120.563546f},
        {65.497364f,25.000000f,-36.549711f,-35.611610f,-120.744242f},
        {69.748095f,26.000000f,-38.913225f,-39.618939f,-121.144932f},
        {73.934247f,27.000000f,-41.274081f,-43.621760f,-121.718144f},
        {78.017093f,28.000000f,-43.632240f,-47.620007f,-122.430926f},
        {81.992987f,29.000000f,-45.987698f,-51.613683f,-123.260796f},
        {85.893642f,30.000000f,-48.340468f,-55.602795f,-124.192874f},
        {89.773447f,31.000000f,-50.690542f,-59.587334f,-125.217811f},
        {93.602042f,32.000000f,-53.037904f,-63.448515f,-126.330270f},
        {96.767884f,33.000000f,-55.383823f,-66.254907f,-127.352307f},
        {100.045306f,34.000000f,-57.729093f,-69.060516f,-128.144353f},
        {102.140590f,34.729595f,-59.439183f,-71.106274f,-128.618398f},
    };
    constexpr int Last=sizeof(Stride)/sizeof(Stride[0])-1;
    constexpr float Start=Stride[8].Cm, Span=Stride[Last].Cm-Start;
    float D=Body.Travel;
    if (D>=Start) D-=int((D-Start)/Span)*Span;
    int I=0;
    while (I<Last-1 && Stride[I+1].Cm<D) ++I;
    const Sample& A=Stride[I];
    const Sample& B=Stride[I+1];
    const float T=(D-A.Cm)/(B.Cm-A.Cm);
    return {D,A.Frame+(B.Frame-A.Frame)*T,A.X+(B.X-A.X)*T,
        A.Y+(B.Y-A.Y)*T,A.Yaw+(B.Yaw-A.Yaw)*T};
}
}
