import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from '../../src/app.module';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { seed } from '../../prisma/seed';

/**
 * Shared test state — persisted to a temp file on disk so that
 * Jest's per-file module sandbox isolation doesn't lose state.
 *
 * Key insight: Jest evaluates ALL test file modules BEFORE running
 * any tests. So we can't read state at import time. Instead, the
 * Proxy reads lazily from disk on every `get`, and writes on every `set`.
 */

const STATE_FILE = path.join(__dirname, '.test-state.json');

interface TokenState {
  adminToken: string;
  adminRefreshToken: string;
  cashierToken: string;
  warehouseToken: string;
}

interface IdState {
  seededProductId: string;
  createdProductId: string;
  createdCustomerId: string;
  createdSupplierId: string;
  createdSalesmanId: string;
  createdCategoryId: number;
  createdAliasId: number;
  deletableCustomerId: string;
  customerWithArId: string;
  deletableSupplierId: string;
  categoryWithProductsId: number;
  seededSupplierId: string;
  seededCustomerId: string;
  seededSalesmanId: string;
  createdPurchaseId: string;
  createdSaleId: string;
}

interface SharedState {
  tokens: TokenState;
  ids: IdState;
}

const defaultState: SharedState = {
  tokens: {
    adminToken: '',
    adminRefreshToken: '',
    cashierToken: '',
    warehouseToken: '',
  },
  ids: {
    seededProductId: '',
    createdProductId: '',
    createdCustomerId: '',
    createdSupplierId: '',
    createdSalesmanId: '',
    createdCategoryId: 0,
    createdAliasId: 0,
    deletableCustomerId: '',
    customerWithArId: '',
    deletableSupplierId: '',
    categoryWithProductsId: 0,
    seededSupplierId: '',
    seededCustomerId: '',
    seededSalesmanId: '',
    createdPurchaseId: '',
    createdSaleId: '',
  },
};

function readState(): SharedState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    }
  } catch {
    // Corrupted file — start fresh
  }
  return JSON.parse(JSON.stringify(defaultState));
}

function writeState(state: SharedState): void {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state), 'utf-8');
}

/**
 * Creates a Proxy that reads from disk on every get and writes on every set.
 * This ensures state written by file 01's tests is visible to file 02's tests,
 * even though all modules are evaluated before any tests run.
 */
function createProxy<T extends object>(section: keyof SharedState): T {
  return new Proxy({} as T, {
    set(_obj, prop, value) {
      if (typeof prop === 'symbol') return true;
      const state = readState();
      (state[section] as any)[prop] = value;
      writeState(state);
      return true;
    },
    get(_obj, prop) {
      if (typeof prop === 'symbol') return undefined;
      if (prop === 'toJSON') return () => readState()[section];
      const state = readState();
      return (state[section] as any)[prop];
    },
    has(_obj, prop) {
      if (typeof prop === 'symbol') return false;
      return prop in defaultState[section];
    },
    ownKeys() {
      return Object.keys(defaultState[section]);
    },
    getOwnPropertyDescriptor(_obj, prop) {
      if (typeof prop === 'symbol') return undefined;
      if (prop in defaultState[section]) {
        const state = readState();
        return { configurable: true, enumerable: true, writable: true, value: (state[section] as any)[prop] };
      }
      return undefined;
    },
  });
}

export const tokens: TokenState = createProxy<TokenState>('tokens');
export const ids: IdState = createProxy<IdState>('ids');

export async function getApp(): Promise<INestApplication> {
  // App singleton stored on the custom environment's shared object
  const shared = (global as any).__shared;
  if (shared && !shared.app) {
    await seed();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider('THROTTLER:MODULE_OPTIONS')
      .useValue([{ name: 'default', ttl: 60000, limit: 10000 }])
      .compile();

    const app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    shared.app = app;
  }
  return shared.app;
}

export async function getServer() {
  return (await getApp()).getHttpServer();
}

export async function closeApp() {
  const shared = (global as any).__shared;
  if (shared?.app) {
    await shared.app.close();
    shared.app = null;
  }
  // Clean up state file
  try {
    fs.unlinkSync(STATE_FILE);
  } catch {
    // ignore
  }
}
