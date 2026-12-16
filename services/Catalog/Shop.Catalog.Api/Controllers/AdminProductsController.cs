using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Shop.Catalog.Api.Common;
using Shop.Catalog.Api.Data;
using Shop.Shared.Constants;

namespace Shop.Catalog.Api.Controllers;

[ApiController]
[Authorize(Roles = Roles.Admin)]
[Route("admin/products")]
public class AdminProductsController(CatalogDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery, Range(1, 100000000)] int page = 1,
        CancellationToken ct = default)
    {
        const int pageSize = 20;
        var products = db.Products.AsNoTracking();
        var total = await products.CountAsync(ct);
        var items = await products.OrderBy(p => p.Name).ThenBy(p => p.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(p => new {
                p.Id, p.Name, p.CategoryId, p.Description, p.Stock, p.Price, p.IsActive,
                Images = p.Images.OrderBy(i => i.SortOrder).Select(i => new {
                    i.Id, Url = ImagePaths.RequestPath + "/" + i.FileName + ImagePaths.Small
                }).ToList()
            }).ToListAsync(ct);
        Response.Headers.CacheControl = "no-store";
        return Ok(new { items, totalPages = (int)Math.Ceiling((double)total / pageSize) });
    }
}
