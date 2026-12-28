#pragma once

namespace Manor
{
enum class Occupation : int { Errand, Eat, Drink, Rest, Sleep };

struct Needs
{
    double Full=80, Water=78, Fatigue=12, Sleepiness=16, Bladder=18;
    void Tick(double Minutes,bool Working,bool Resting,bool Asleep);
    static constexpr int Fields=5;
    void Store(float* Out) const;
    bool Read(const float* In);
};

// One shared larder, independent people. Only completed actions spend stock.
// This is the Dusk household for the trial day, not a daily replenishment.
struct Family
{
    Needs Resident,Player;
    int Portions=9, Drinks=12;
    int Meals=0, ServedDay=1, Trips=0, Course=0;
    Occupation Task=Occupation::Errand;
    double Done=0, Care=0, Work=0;
    bool Helping=false;
    void Plan(int Day,double Minute);
    void Advance(double Minutes,bool Arrived,bool Working,bool Nearby,bool PlayerMoving);
    bool BeginCare(bool Nearby);
    bool CanHelp() const;
    static constexpr double HelpMinutes=4;
    static constexpr int Fields=2*Needs::Fields+11;
    void Store(float* Out) const;
    bool Read(const float* In,int Day);
};
}
