#pragma once

namespace Manor
{
enum class Occupation : int { Errand, Eat, Drink, Rest, Sleep, Toilet };

struct Needs
{
    double Full=80, Water=78, Fatigue=12, Sleepiness=16, Bladder=18;
    // body-needs.js toiletThreshold at the default tolerance of 50.
    static constexpr double UsualThreshold=67;
    double Bowel=16, LiquidLoad=0, FoodLoad=0;
    bool HandsSoiled=false;
    bool NeedsToilet() const { return Bladder>=UsualThreshold || Bowel>=UsualThreshold; }
    bool LongVisit() const { return Bowel>=UsualThreshold*.62; }
    void Tick(double Minutes,bool Working,bool Resting,bool Asleep,bool QuietBreak=false);
    static constexpr int Fields=5;
    void Store(float* Out) const;
    bool Read(const float* In);
    static constexpr int DigestionFields=3;
    void StoreDigestion(float* Out) const;
    bool ReadDigestion(const float* In);
};

struct Family;

// One resident's own day. No clock, player, stock or duplicate larder.
struct ResidentDay
{
    static constexpr double Rise=360, Breakfast=390, BreakfastEnd=520, Lunch=720;
    static constexpr double Nap=780, Wake=835, LunchEnd=855, Afternoon=960, Supper=1080;
    static constexpr double Evening=1200, SupperEnd=1215, Bedtime=1320;
    static constexpr bool Napping(double Minute) { return Minute>=Nap && Minute<Wake; }
    static double NextChange(double Minute);
    Needs Resident;
    int Meals=0, ServedDay=1, Trips=0, Course=0;
    Occupation Task=Occupation::Errand;
    double Done=0, Work=0;
    static constexpr double MealMinutes=18, DrinkMinutes=2;
    static constexpr int ProgressFields=7;
    void StoreProgress(float* Out) const;
    bool ReadProgress(const float* Values,const Family& House,int Day);
    void Choose(const Family& House,int Day,double Minute,bool ToiletFree);
    void Settle(Family& House,double Minutes,bool Arrived,bool Working);
};

// Retain the first resident in place for the Dusk and N01 save layouts.
// Additional residents only need their own ResidentDay, never a second Family.
struct Family : ResidentDay
{
    Needs Player;
    int Portions=9, Drinks=12;
    double Care=0;
    bool Helping=false;
    void Plan(int Day,double Minute,bool ToiletFree);
    void Advance(double Minutes,bool Arrived,bool Working,bool Nearby,bool PlayerMoving);
    bool BeginCare(bool Nearby);
    void CancelCare() { Helping=false; Care=0; }
    bool CanHelp() const;
    static constexpr double HelpMinutes=4;
    static constexpr int Fields=2*Needs::Fields+11;
    void Store(float* Out) const;
    bool Read(const float* In,int Day);
};
}
