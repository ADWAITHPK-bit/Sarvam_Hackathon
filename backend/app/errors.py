import uuid


class AppError(Exception):
    def __init__(self, code: str, message: str, status=400, retryable=False, details=None):
        self.code, self.message, self.status = code, message, status
        self.retryable, self.details = retryable, details or {}

    def envelope(self):
        return {"error": {"code": self.code, "message": self.message, "retryable": self.retryable,
                          "request_id": str(uuid.uuid4()), "details": self.details}}
