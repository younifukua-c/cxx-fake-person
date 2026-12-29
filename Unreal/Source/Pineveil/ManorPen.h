#pragma once
#include "ManorEcology.h"
#include "ManorSession.h"

namespace Manor
{
// Local to the physical rack and adjacent transfer pen. The hopper, tank,
// hen and daily receipts remain exclusively in Ecology.
struct PenStock
{
    int Eggs=0, Reserve=0;

    bool Fits(int Places,double Generation,double LastEgg) const
    {
        return Eggs>=0 && Eggs<=Places && Eggs<=LastEgg &&
            (Reserve==0 || (Reserve==1 && Generation==1));
    }
};

enum class PenUse { None, Scatter, Open, Shut, Collect, Clear, Transfer };

// A short, continuous interaction. Only the completed result is persistent.
// The scene owns the selected fixture and confirms uninterrupted contact.
struct PenWork
{
    PenUse Intent=PenUse::None;
    int Day=0, Generation=0;
    double Started=0;

    void Cancel() { Intent=PenUse::None; }

    static bool Present(const Session& S,const Ecology& Y)
    {
        return S.Playing && !S.Holding() && !S.Home.Helping && !S.Player.Moving &&
            Y.Through==(S.Day-1)*1440LL+int(S.Minute);
    }

    bool Begin(PenUse Use,const Session& S,const Ecology& Y,unsigned Seed,
        const PenStock& Stock,int Places,bool Contact)
    {
        Cancel();
        if (!Contact || !Present(S,Y) || !Stock.Fits(Places,Y.Bird.Generation,Y.EggTaken)) return false;
        // Ask the existing transactional rules without spending a ration,
        // changing the valve, issuing an egg or rolling a second random stream.
        Ecology Preview=Y;
        PenStock Trial=Stock;
        if (!Apply(Use,Preview,Seed,Trial,Places)) return false;
        Day=S.Day;
        Started=S.Minute;
        Generation=Y.Bird.Generation;
        Intent=Use;
        return true;
    }

    bool Continue(const Session& S,Ecology& Y,unsigned Seed,PenStock& Stock,int Places,bool Contact)
    {
        if (Intent==PenUse::None) return false;
        if (!Contact || S.Day!=Day || S.Minute<Started || Generation!=Y.Bird.Generation ||
            !Present(S,Y) || !Stock.Fits(Places,Generation,Y.EggTaken))
        {
            Cancel();
            return false;
        }
        // Provisional game minutes, measured only by the household clock.
        const double Minutes=Intent==PenUse::Clear ? 3. : Intent==PenUse::Transfer ? 2. :
            Intent==PenUse::Scatter ? 1.5 : Intent==PenUse::Collect ? 1. : .5;
        if (S.Minute-Started<Minutes) return false;
        const PenUse Due=Intent;
        Cancel();
        return Apply(Due,Y,Seed,Stock,Places);
    }

private:
    static bool Apply(PenUse Use,Ecology& Y,unsigned Seed,PenStock& Stock,int Places)
    {
        switch (Use)
        {
        case PenUse::Scatter: return Y.Scatter();
        case PenUse::Open: return Y.SetValve(true);
        case PenUse::Shut: return Y.SetValve(false);
        case PenUse::Collect:
            if (Stock.Eggs>=Places || !Y.TakeEgg(Seed)) return false;
            ++Stock.Eggs;
            return true;
        case PenUse::Clear: return Y.Clear();
        case PenUse::Transfer: return Y.Replace(Seed,Stock.Reserve);
        default: return false;
        }
    }
};
}
