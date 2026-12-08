"""One error format for the whole API: {"error": {"code": ..., "message": ..., "details": [...]}}.

Error responses never echo user input, file contents, stack traces or file-system paths.
"""
import logging

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("dermai")


class AppError(Exception):
    def __init__(self, status_code: int, code: str, message: str, headers: dict | None = None, details: list | None = None):
        super().__init__(message)
        self.status_code, self.code, self.message, self.headers = status_code, code, message, headers
        self.details = details


def error_response(status_code: int, code: str, message: str, details=None, headers=None) -> JSONResponse:
    body = {"error": {"code": code, "message": message}}
    if details:
        body["error"]["details"] = details
    return JSONResponse(status_code=status_code, content=body, headers=headers)


_HTTP_MESSAGES = {404: ("not_found", "The requested resource was not found."),
                  405: ("method_not_allowed", "This method is not allowed for this resource.")}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request, exc: AppError):
        return error_response(exc.status_code, exc.code, exc.message, details=exc.details, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(request, exc: RequestValidationError):
        details = [{"field": ".".join(str(p) for p in e.get("loc", ())), "problem": e.get("msg", "invalid")}
                   for e in exc.errors()]
        return error_response(422, "request_invalid",
                              "The request is missing required data or contains invalid data.", details)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request, exc: StarletteHTTPException):
        code, message = _HTTP_MESSAGES.get(exc.status_code, ("http_error", "The request could not be processed."))
        return error_response(exc.status_code, code, message)

    @app.exception_handler(Exception)
    async def _unexpected_error(request, exc: Exception):
        log.exception("Unhandled error on %s %s", request.method, request.url.path)
        return error_response(500, "internal_error", "An unexpected error occurred.")
