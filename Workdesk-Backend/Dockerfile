# ---- build ----
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

# Restore (layer-cached on csproj changes only)
COPY Workdesk.sln ./
COPY src/Workdesk.Domain/Workdesk.Domain.csproj           src/Workdesk.Domain/
COPY src/Workdesk.Application/Workdesk.Application.csproj  src/Workdesk.Application/
COPY src/Workdesk.Infrastructure/Workdesk.Infrastructure.csproj src/Workdesk.Infrastructure/
COPY src/Workdesk.Api/Workdesk.Api.csproj                 src/Workdesk.Api/
RUN dotnet restore src/Workdesk.Api/Workdesk.Api.csproj

# Build + publish
COPY . .
RUN dotnet publish src/Workdesk.Api/Workdesk.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

# ---- runtime ----
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

# curl is needed by the container HEALTHCHECK (compose hits /health with it).
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Workdesk.Api.dll"]
