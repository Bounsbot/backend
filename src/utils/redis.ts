import { createKeyv, type RedisClientType } from '@keyv/redis';
import { Logger } from '@nestjs/common';

/** Redis coupé : les lectures répondent « rien en cache » tout de suite au lieu d'attendre ou d'arrêter l'API */
export const redisStore = () => {
  const logger = new Logger('Redis');
  const keyv = createKeyv(
    { url: `redis://:${encodeURIComponent(process.env.REDIS_PASSWORD)}@redis:${process.env.REDIS_PORT}`, disableOfflineQueue: true },
    { throwOnConnectError: false, connectionTimeout: 1000 },
  );
  // sans écouteur, Node traite la moindre coupure comme une erreur fatale
  (keyv.store.client as RedisClientType).on('error', (error) => logger.warn(error.message || error.code));
  keyv.on('error', (error) => logger.warn(error.message));
  return keyv;
};
