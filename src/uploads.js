const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const page = fs.readFileSync(path.join(__dirname, 'upload.html'), 'utf8');

function sha(value) {
  return crypto.createHash('sha256').update(value).digest();
}

module.exports = function registerUploads(app, strictLimit) {
  const { bucket, apiKey, maxBytes, expiresIn, contentType } = config.upload;
  if (!bucket || !apiKey) return;

  const { S3Client } = require('@aws-sdk/client-s3');
  const { createPresignedPost } = require('@aws-sdk/s3-presigned-post');
  const s3 = new S3Client({});
  const expected = sha(apiKey);

  app.get('/upload', async (req, reply) => reply.type('text/html').send(page));

  app.post(
    '/uploads/presign',
    {
      ...strictLimit,
      onRequest: async (req, reply) => {
        const provided = req.headers['x-api-key'];
        if (typeof provided !== 'string' || !crypto.timingSafeEqual(sha(provided), expected)) {
          return reply.code(401).send({ error: 'invalid api key' });
        }
      },
      schema: {
        body: {
          type: 'object',
          required: ['filename'],
          additionalProperties: false,
          properties: { filename: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,100}\\.json$' } },
        },
      },
    },
    async (req) => {
      const key = `uploads/${crypto.randomUUID()}-${req.body.filename}`;
      const { url, fields } = await createPresignedPost(s3, {
        Bucket: bucket,
        Key: key,
        Fields: { 'Content-Type': contentType },
        Conditions: [['content-length-range', 1, maxBytes]],
        Expires: expiresIn,
      });
      return { url, fields, key, expiresIn };
    },
  );
};
