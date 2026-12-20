FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["Backend/FYPManagementSystem.Api/FYPManagementSystem.Api/FYPManagementSystem.Api.csproj", "Backend/FYPManagementSystem.Api/FYPManagementSystem.Api/"]
RUN dotnet restore "Backend/FYPManagementSystem.Api/FYPManagementSystem.Api/FYPManagementSystem.Api.csproj"

COPY Backend/FYPManagementSystem.Api/FYPManagementSystem.Api/ Backend/FYPManagementSystem.Api/FYPManagementSystem.Api/
RUN dotnet publish "Backend/FYPManagementSystem.Api/FYPManagementSystem.Api/FYPManagementSystem.Api.csproj" -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

ENTRYPOINT ["dotnet", "FYPManagementSystem.Api.dll"]
