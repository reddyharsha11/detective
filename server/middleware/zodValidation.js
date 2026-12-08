import { z } from 'zod';

export const emptyRequestSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

export const validateRequest = (schema) => async (req, res, next) => {
  try {
    const parsed = await schema.parseAsync({
      body: req.body,
      query: req.query,
      params: req.params
    });
    req.body = parsed.body;
    req.query = parsed.query;
    req.params = parsed.params;
    return next();
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: error.errors?.map((err) => ({
          path: err.path.join('.'),
          message: err.message
        }))
      }
    });
  }
};
