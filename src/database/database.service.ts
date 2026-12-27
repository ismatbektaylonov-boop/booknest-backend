import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createConnection, type Connection, type Schema } from 'mongoose';
import type { Environment } from '../config/environment.js';

@Injectable()
export class DatabaseService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);
  private connection?: Connection;
  private retry?: NodeJS.Timeout;
  private stopping = false;

  constructor(private readonly config: ConfigService<Environment, true>) {}

  onModuleInit(): void {
    const uri = this.config.get('MONGODB_URI', { infer: true });
    if (!uri) {
      this.logger.warn('MongoDB is not configured; readiness is unavailable');
      return;
    }
    this.connect(uri);
  }

  private connect(uri: string): void {
    const connection = createConnection(uri, {
      dbName: 'BookNest',
      serverSelectionTimeoutMS: 5000,
      bufferCommands: false,
    });
    this.connection = connection;
    connection.on('error', () => this.logger.error('MongoDB connection error'));
    connection.on('disconnected', () =>
      this.logger.warn('MongoDB disconnected'),
    );
    void connection
      .asPromise()
      .then(() => {
        this.logger.log('MongoDB connected');
      })
      .catch(async () => {
        this.logger.error('MongoDB connection failed; retrying');
        await connection.close().catch(() => undefined);
        if (!this.stopping)
          this.retry = setTimeout(() => this.connect(uri), 5000);
      });
  }

  async waitForConnection(): Promise<void> {
    if (!this.connection) throw new ServiceUnavailableException();
    await this.connection.asPromise();
  }

  async getModel<T>(name: string, schema: Schema<T>) {
    const connection = this.connection;
    if (connection?.readyState !== 1) {
      throw new ServiceUnavailableException();
    }

    const model = connection.model<T>(name, schema);
    // Await unique and TTL index creation before accepting writes.
    await model.init();
    return model;
  }

  async isReady(): Promise<boolean> {
    if (this.connection?.readyState !== 1 || !this.connection.db) return false;
    try {
      await this.connection.db.admin().ping();
      return true;
    } catch {
      return false;
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopping = true;
    if (this.retry) clearTimeout(this.retry);
    await this.connection?.close();
  }
}
