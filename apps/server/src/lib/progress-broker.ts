import { EventEmitter } from "node:events";

import type { ProgressMessage } from "@pixel-forge/shared";

import { createRedisClient } from "./redis";

export class ProgressBroker {
  private readonly emitter = new EventEmitter();
  private readonly publisher = createRedisClient();
  private readonly subscriber = createRedisClient();
  private started = false;

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  private channel(taskId: string) {
    return `generation:progress:${taskId}`;
  }

  async start() {
    if (this.started) {
      return;
    }

    this.subscriber.on("pmessage", (_pattern, channel, message) => {
      try {
        this.emitter.emit(channel, JSON.parse(message) as ProgressMessage);
      } catch {
        // ignore malformed pub/sub payloads
      }
    });

    await this.subscriber.psubscribe("generation:progress:*");
    this.started = true;
  }

  async publish(taskId: string, payload: ProgressMessage) {
    await this.publisher.publish(this.channel(taskId), JSON.stringify(payload));
  }

  subscribe(taskId: string, handler: (message: ProgressMessage) => void) {
    const channel = this.channel(taskId);
    const listener = (message: ProgressMessage) => handler(message);
    this.emitter.on(channel, listener);

    return () => {
      this.emitter.off(channel, listener);
    };
  }

  async stop() {
    await Promise.allSettled([this.publisher.quit(), this.subscriber.quit()]);
    this.emitter.removeAllListeners();
    this.started = false;
  }
}
