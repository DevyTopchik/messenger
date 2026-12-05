import { createAuthService } from "./authService.js";
import { createChatService } from "./chatService.js";
import { createMessageService } from "./messageService.js";
import { createRealtimeService } from "./realtimeService.js";
import { createUserService } from "./userService.js";
import { createChatRepository } from "../persistence/chatRepository.js";
import { createMessageRepository } from "../persistence/messageRepository.js";
import { createTokenRepository } from "../persistence/tokenRepository.js";
import { createUserRepository } from "../persistence/userRepository.js";

export function createServices(db, config) {
  const users = createUserRepository(db);
  const tokens = createTokenRepository(db);
  const chats = createChatRepository(db);
  const messages = createMessageRepository(db);

  return {
    users,
    auth: createAuthService({ users, tokens, config }),
    user: createUserService({ users, config }),
    chat: createChatService({ users, chats, config }),
    message: createMessageService({ chats, messages, users, config }),
    realtime: createRealtimeService({ chats }),
  };
}
