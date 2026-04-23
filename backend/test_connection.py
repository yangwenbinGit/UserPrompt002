import sys
sys.path.insert(0, '.')

print("=" * 50)
print("Testing database connection...")
print("=" * 50)

try:
    from app.config import settings
    print(f"Database URL: {settings.DATABASE_URL}")
    print(f"Redis URL: {settings.REDIS_URL}")
except Exception as e:
    print(f"Failed to load config: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n" + "=" * 50)
print("Testing PostgreSQL connection...")
print("=" * 50)

try:
    import psycopg2
    from sqlalchemy import create_engine, text
    
    engine = create_engine(settings.DATABASE_URL)
    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1 as test"))
        for row in result:
            print(f"PostgreSQL connection successful: {row}")
        conn.commit()
    print("PostgreSQL connection OK!")
except Exception as e:
    print(f"PostgreSQL connection FAILED: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 50)
print("Testing Redis connection...")
print("=" * 50)

try:
    import redis.asyncio as redis
    import asyncio
    
    async def test_redis():
        r = redis.from_url(settings.REDIS_URL)
        await r.ping()
        print("Redis connection OK!")
        await r.set("test_key", "test_value")
        value = await r.get("test_key")
        print(f"Redis set/get test OK: {value}")
        await r.delete("test_key")
        await r.close()
    
    asyncio.run(test_redis())
except Exception as e:
    print(f"Redis connection FAILED: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 50)
print("Testing database table creation...")
print("=" * 50)

try:
    from app.models import Base
    from app.dependencies import engine
    
    Base.metadata.create_all(bind=engine)
    print("Database tables created/verified OK!")
    
    from sqlalchemy import inspect
    inspector = inspect(engine)
    tables = inspector.get_table_names()
    print(f"Tables in database: {tables}")
except Exception as e:
    print(f"Table creation FAILED: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 50)
print("All tests completed!")
print("=" * 50)
