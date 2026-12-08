process.env.NODE_ENV = 'test';
process.env.PORT = '8080';
process.env.MONGO_URI = 'mongodb://localhost:27017/lost-and-found-test';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_16_chars_long';
process.env.GEMINI_API_KEY = 'test_gemini_api_key';
process.env.GEMINI_MODEL = 'gemini-2.5-flash';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.MIN_MATCH_THRESHOLD = '0.60';
