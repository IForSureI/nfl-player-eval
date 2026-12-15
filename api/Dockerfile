FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props PlayerEval.sln ./
COPY src/PlayerEval.Core/PlayerEval.Core.csproj src/PlayerEval.Core/
COPY src/PlayerEval.Data/PlayerEval.Data.csproj src/PlayerEval.Data/
COPY src/PlayerEval.Api/PlayerEval.Api.csproj src/PlayerEval.Api/
RUN dotnet restore src/PlayerEval.Api/PlayerEval.Api.csproj
COPY src/ src/
RUN dotnet publish src/PlayerEval.Api/PlayerEval.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "PlayerEval.Api.dll"]
