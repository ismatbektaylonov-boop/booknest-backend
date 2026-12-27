import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { DatabaseService } from './../src/database/database.service.js';

describe('Foundation endpoints (e2e)', () => {
  let app: INestApplication<App>;
  const database = { isReady: vi.fn(async () => false) };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService).useValue(database).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('serves liveness', async () => {
    await request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok' });
  });
  it('reports database readiness without sensitive details', async () => {
    await request(app.getHttpServer()).get('/health/ready').expect(503).expect({ statusCode: 503, message: 'Service unavailable' });
    database.isReady.mockResolvedValueOnce(true);
    await request(app.getHttpServer()).get('/health/ready').expect(200).expect({ status: 'ok' });
  });
  it('serves the GraphQL query', async () => {
    await request(app.getHttpServer()).post('/graphql').send({ query: '{ hello }' }).expect(200).expect(({ body }) => {
      expect(body.data).toEqual({ hello: 'BookNest API' });
    });
  });
  it('returns a consistent HTTP error', async () => {
    await request(app.getHttpServer()).get('/missing').expect(404).expect(({ body }) => {
      expect(body.statusCode).toBe(404);
      expect(body.message).toBeDefined();
    });
  });
  afterAll(async () => { await app.close(); });
});
