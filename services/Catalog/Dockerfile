FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Build.props Directory.Packages.props ./

COPY services/Catalog/Shop.Catalog.Api/Shop.Catalog.Api.csproj services/Catalog/Shop.Catalog.Api/
COPY shared/Shop.Shared/Shop.Shared.csproj shared/Shop.Shared/
RUN dotnet restore services/Catalog/Shop.Catalog.Api/Shop.Catalog.Api.csproj

COPY services/Catalog/Shop.Catalog.Api services/Catalog/Shop.Catalog.Api
COPY shared/Shop.Shared/ shared/Shop.Shared/
RUN --mount=type=secret,id=sixlabors_license,required=true \
    dotnet publish services/Catalog/Shop.Catalog.Api/Shop.Catalog.Api.csproj \
    -c Release -o /app/publish --no-restore \
    -p:SixLaborsLicenseFile=/run/secrets/sixlabors_license

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080
ENTRYPOINT [ "dotnet", "Shop.Catalog.Api.dll"]
