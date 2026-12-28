#pragma once
#include "Containers/UnrealString.h"

class UWorld;
class AActor;
class UMaterialInterface;

namespace ManorDecor
{
    UMaterialInterface* Master(const FString& Finish);
    void FinishRoom(UWorld* World);
    AActor* InstallDoor(UWorld* World);
}
