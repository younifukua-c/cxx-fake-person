#pragma once
#include "Containers/UnrealString.h"

class UWorld;
class AActor;
class UMaterialInterface;

namespace ManorDecor
{
    UMaterialInterface* Master(const FString& Finish);
    bool FinishRoom(UWorld* World, AActor* Dining);
    AActor* InstallDoor(UWorld* World);
}
