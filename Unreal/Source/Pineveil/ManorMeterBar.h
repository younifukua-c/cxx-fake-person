#pragma once

// Viewport pixels. Drawing and hit testing use the same slots, including
// the narrow layout below the clock. No simulation or renderer dependency.
namespace Manor
{
struct MeterBar
{
    static constexpr int Count=6;
    float Left, Top, Cell, Height;
    MeterBar(float Width,float Scale)
    {
        Cell=50*Scale;
        Height=42*Scale;
        const bool Inline=Width>=700*Scale;
        const float Start=Inline ? 350*Scale : 20*Scale;
        const float Center=(Width-Count*Cell)*.5f;
        Left=Start>Center?Start:Center;
        Top=(Inline?20:70)*Scale;
    }
    int Hit(float X,float Y) const
    {
        if (X<Left || Y<Top || X>=Left+Cell*Count || Y>=Top+Height) return -1;
        const int Index=int((X-Left)/Cell);
        return Index<Count ? Index : -1;
    }
};
}
