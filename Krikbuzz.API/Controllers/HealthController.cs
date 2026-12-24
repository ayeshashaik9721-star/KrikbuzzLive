
using Microsoft.AspNetCore.Mvc;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Route("api/health")]
    public class HealthController : ControllerBase
    {
        [HttpGet]
        public IActionResult GetHealth()
        {
            return Ok(new
            {
                status = "Healthy",
                message = "Krikbuzz API is running successfully!"
            });
        }
    }
}
