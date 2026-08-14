/* =========================================================
   R2 FOOTBALL GAMES
   online.js
   CLIENT + WEBSOCKET SERVER
   =========================================================
   IMPORTANT:
   - Browser side uses the R2_ONLINE object.
   - Node.js server is included at the bottom of this file.
   - Browser cannot execute the Node.js server section.
   - To run the server, use:
       node online.js server
   - Install once:
       npm install ws
   ========================================================= */

"use strict";


/* =========================================================
   CLIENT CONFIG
   ========================================================= */

const R2_ONLINE_CONFIG = {
  serverUrl: "",

  roomCodeLength: 6,
  maxPlayersPerRoom: 2,

  reconnectAttempts: 8,
  reconnectDelay: 1000,

  heartbeatInterval: 15000,
  connectionTimeout: 8000,

  maxMessageSize: 256000
};


/* =========================================================
   CLIENT UTILITIES
   ========================================================= */

function r2OnlineRandomCode(length = 6) {

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let result = "";

  for (let i = 0; i < length; i++) {
    result += chars[
      Math.floor(Math.random() * chars.length)
    ];
  }

  return result;
}


function r2OnlineFriendId() {

  let result = "";

  for (let i = 0; i < 16; i++) {
    result += Math.floor(Math.random() * 10);
  }

  return result;
}


function r2OnlineParse(value) {

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}


function r2OnlineClone(value) {

  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}


/* =========================================================
   ONLINE CLIENT
   ========================================================= */

class R2OnlineClient {

  constructor(options = {}) {

    this.config = {
      ...R2_ONLINE_CONFIG,
      ...options
    };

    this.socket = null;

    this.connected = false;
    this.connecting = false;
    this.intentionalClose = false;

    this.playerId = null;
    this.playerName = null;

    this.roomCode = null;
    this.sessionToken = null;

    this.roomState = null;

    this.reconnectCount = 0;

    this.listeners = new Map();

    this.pendingMessages = [];

    this.heartbeatTimer = null;
    this.connectionTimer = null;
    this.reconnectTimer = null;

    this.lastSequence = 0;

    this.storageKey = "r2_online_session";

    this.loadSession();
  }


  /* =======================================================
     EVENTS
     ======================================================= */

  on(eventName, callback) {

    if (typeof callback !== "function") {
      return () => {};
    }

    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    this.listeners.get(eventName).add(callback);

    return () => this.off(eventName, callback);
  }


  off(eventName, callback) {

    const group = this.listeners.get(eventName);

    if (!group) return;

    group.delete(callback);

    if (!group.size) {
      this.listeners.delete(eventName);
    }
  }


  emit(eventName, payload = {}) {

    const group = this.listeners.get(eventName);

    if (!group) return;

    group.forEach(callback => {

      try {
        callback(payload);
      } catch (error) {
        console.error(
          "R2 ONLINE EVENT ERROR:",
          error
        );
      }

    });
  }


  /* =======================================================
     SESSION
     ======================================================= */

  loadSession() {

    try {

      const saved =
        localStorage.getItem(this.storageKey);

      if (!saved) return;

      const data =
        r2OnlineParse(saved);

      if (!data) return;

      this.playerId =
        data.playerId || null;

      this.playerName =
        data.playerName || null;

      this.roomCode =
        data.roomCode || null;

      this.sessionToken =
        data.sessionToken || null;

    } catch {}
  }


  saveSession() {

    try {

      localStorage.setItem(
        this.storageKey,
        JSON.stringify({
          playerId: this.playerId,
          playerName: this.playerName,
          roomCode: this.roomCode,
          sessionToken: this.sessionToken
        })
      );

    } catch {}
  }


  clearSession() {

    try {
      localStorage.removeItem(
        this.storageKey
      );
    } catch {}
  }


  /* =======================================================
     PLAYER
     ======================================================= */

  setPlayer(name, id = null) {

    const cleanName =
      String(name || "")
        .trim()
        .slice(0, 32);

    if (!cleanName) {
      throw new Error(
        "اكتب اسم اللاعب أولاً"
      );
    }

    this.playerName = cleanName;

    this.playerId =
      id ||
      this.playerId ||
      r2OnlineFriendId();

    this.saveSession();

    return {
      id: this.playerId,
      name: this.playerName
    };
  }


  /* =======================================================
     ROOM CODE
     ======================================================= */

  normalizeRoomCode(code) {

    return String(code || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(
        0,
        this.config.roomCodeLength
      );
  }


  isValidRoomCode(code) {

    return (
      this.normalizeRoomCode(code).length ===
      this.config.roomCodeLength
    );
  }


  generateRoomCode() {

    return r2OnlineRandomCode(
      this.config.roomCodeLength
    );
  }


  /* =======================================================
     CONNECT
     ======================================================= */

  connect() {

    if (
      this.connected &&
      this.socket
    ) {
      return Promise.resolve(true);
    }

    if (this.connecting) {
      return Promise.resolve(false);
    }

    if (!this.config.serverUrl) {

      console.warn(
        "R2 ONLINE: serverUrl is empty. " +
        "Set it to your WebSocket server."
      );

      return Promise.reject(
        new Error(
          "WebSocket server URL غير موجود"
        )
      );
    }


    return new Promise((resolve, reject) => {

      this.connecting = true;
      this.intentionalClose = false;

      let finished = false;


      const finish = (
        success,
        error = null
      ) => {

        if (finished) return;

        finished = true;

        clearTimeout(
          this.connectionTimer
        );

        if (success) {
          resolve(true);
        } else {
          reject(
            error ||
            new Error("فشل الاتصال")
          );
        }
      };


      try {

        this.socket =
          new WebSocket(
            this.config.serverUrl
          );

      } catch (error) {

        this.connecting = false;

        finish(false, error);

        return;
      }


      this.connectionTimer =
        setTimeout(() => {

          if (!this.connected) {

            try {
              this.socket.close();
            } catch {}

            this.connecting = false;

            finish(
              false,
              new Error(
                "انتهت مهلة الاتصال"
              )
            );
          }

        }, this.config.connectionTimeout);


      this.socket.onopen = () => {

        this.connected = true;
        this.connecting = false;

        this.reconnectCount = 0;

        this.startHeartbeat();

        this.emit("connected");

        this.flushPendingMessages();

        finish(true);
      };


      this.socket.onmessage = event => {

        this.handleMessage(
          event.data
        );
      };


      this.socket.onerror = error => {

        this.emit("error", {
          type: "socket",
          error
        });

        if (!this.connected) {

          this.connecting = false;

          finish(
            false,
            new Error(
              "تعذر الاتصال بالسيرفر"
            )
          );
        }
      };


      this.socket.onclose = event => {

        const wasConnected =
          this.connected;

        this.connected = false;
        this.connecting = false;

        this.stopHeartbeat();

        this.emit(
          "disconnected",
          {
            code: event.code,
            reason: event.reason,
            wasConnected
          }
        );

        if (!this.intentionalClose) {
          this.scheduleReconnect();
        }
      };

    });
  }


  /* =======================================================
     RECONNECT
     ======================================================= */

  scheduleReconnect() {

    if (
      this.intentionalClose ||
      this.reconnectCount >=
      this.config.reconnectAttempts
    ) {
      return;
    }

    if (this.reconnectTimer) {
      return;
    }

    const attempt =
      this.reconnectCount + 1;

    const delay =
      Math.min(
        10000,
        this.config.reconnectDelay *
        Math.pow(1.4, attempt - 1)
      );

    this.reconnectCount = attempt;

    this.emit(
      "reconnecting",
      {
        attempt,
        delay
      }
    );

    this.reconnectTimer =
      setTimeout(() => {

        this.reconnectTimer = null;

        this.connect()
          .catch(() => {
            this.scheduleReconnect();
          });

      }, delay);
  }


  /* =======================================================
     DISCONNECT
     ======================================================= */

  disconnect() {

    this.intentionalClose = true;

    clearTimeout(
      this.reconnectTimer
    );

    clearTimeout(
      this.connectionTimer
    );

    this.stopHeartbeat();

    if (this.socket) {

      try {
        this.socket.close(
          1000,
          "client disconnect"
        );
      } catch {}
    }

    this.socket = null;

    this.connected = false;
    this.connecting = false;
  }


  /* =======================================================
     HEARTBEAT
     ======================================================= */

  startHeartbeat() {

    this.stopHeartbeat();

    this.heartbeatTimer =
      setInterval(() => {

        this.send({
          type: "ping"
        });

      }, this.config.heartbeatInterval);
  }


  stopHeartbeat() {

    if (this.heartbeatTimer) {

      clearInterval(
        this.heartbeatTimer
      );

      this.heartbeatTimer = null;
    }
  }


  /* =======================================================
     SEND
     ======================================================= */

  send(packet) {

    const message = {
      ...packet,
      playerId: this.playerId,
      roomCode: this.roomCode,
      clientTime: Date.now()
    };


    let text;

    try {
      text = JSON.stringify(message);
    } catch {

      this.emit("error", {
        type: "serialization"
      });

      return false;
    }


    if (
      text.length >
      this.config.maxMessageSize
    ) {

      this.emit("error", {
        type: "message_too_large"
      });

      return false;
    }


    if (
      !this.socket ||
      this.socket.readyState !==
      WebSocket.OPEN
    ) {

      this.pendingMessages.push(
        message
      );

      return false;
    }


    try {

      this.socket.send(text);

      return true;

    } catch (error) {

      this.pendingMessages.push(
        message
      );

      this.emit(
        "error",
        {
          type: "send",
          error
        }
      );

      return false;
    }
  }


  flushPendingMessages() {

    if (!this.connected) {
      return;
    }

    const queue =
      [...this.pendingMessages];

    this.pendingMessages = [];

    queue.forEach(packet => {
      this.send(packet);
    });
  }


  /* =======================================================
     RECEIVE
     ======================================================= */

  handleMessage(raw) {

    if (
      typeof raw !== "string" ||
      raw.length >
      this.config.maxMessageSize
    ) {
      return;
    }


    const packet =
      r2OnlineParse(raw);

    if (
      !packet ||
      typeof packet !== "object"
    ) {
      return;
    }


    if (
      Number.isFinite(
        Number(packet.sequence)
      )
    ) {

      const sequence =
        Number(packet.sequence);

      if (
        sequence <=
        this.lastSequence
      ) {
        return;
      }

      this.lastSequence =
        sequence;
    }


    switch (packet.type) {

      case "pong":
        this.emit("pong", packet);
        break;


      case "room_created":
        this.roomCode =
          this.normalizeRoomCode(
            packet.roomCode
          );

        if (packet.sessionToken) {
          this.sessionToken =
            packet.sessionToken;
        }

        this.saveSession();

        this.emit(
          "roomCreated",
          packet
        );
        break;


      case "room_joined":

        this.roomCode =
          this.normalizeRoomCode(
            packet.roomCode
          );

        if (packet.sessionToken) {
          this.sessionToken =
            packet.sessionToken;
        }

        this.saveSession();

        this.emit(
          "roomJoined",
          packet
        );
        break;


      case "room_state":

        this.roomState =
          r2OnlineClone(
            packet.room
          );

        this.emit(
          "roomState",
          packet
        );
        break;


      case "player_joined":
        this.emit(
          "playerJoined",
          packet
        );
        break;


      case "player_left":
        this.emit(
          "playerLeft",
          packet
        );
        break;


      case "game_action":
        this.emit(
          "gameAction",
          packet
        );
        break;


      case "auction_update":
        this.emit(
          "auctionUpdate",
          packet
        );
        break;


      case "auction_finished":
        this.emit(
          "auctionFinished",
          packet
        );
        break;


      case "team_update":
        this.emit(
          "teamUpdate",
          packet
        );
        break;


      case "captain_update":
        this.emit(
          "captainUpdate",
          packet
        );
        break;


      case "match_result":
        this.emit(
          "matchResult",
          packet
        );
        break;


      case "chat":
        this.emit(
          "chat",
          packet
        );
        break;


      case "server_error":
        this.emit(
          "serverError",
          packet
        );
        break;


      default:
        this.emit(
          "message",
          packet
        );
    }
  }


  /* =======================================================
     CREATE ROOM
     ======================================================= */

  async createRoom({
    game = "proMax",
    roomCode = null
  } = {}) {

    if (!this.playerName) {
      throw new Error(
        "حدد اسم اللاعب قبل إنشاء الغرفة"
      );
    }

    await this.connect();

    const code =
      this.normalizeRoomCode(
        roomCode ||
        this.generateRoomCode()
      );

    this.roomCode = code;

    this.saveSession();

    this.send({
      type: "create_room",
      game,
      roomCode: code,
      player: {
        id: this.playerId,
        name: this.playerName
      }
    });

    return code;
  }


  /* =======================================================
     JOIN ROOM
     ======================================================= */

  async joinRoom(
    roomCode,
    {
      game = "proMax"
    } = {}
  ) {

    if (!this.playerName) {
      throw new Error(
        "حدد اسم اللاعب قبل دخول الغرفة"
      );
    }

    const code =
      this.normalizeRoomCode(
        roomCode
      );

    if (!this.isValidRoomCode(code)) {
      throw new Error(
        "كود الغرفة يجب أن يكون 6 خانات"
      );
    }

    await this.connect();

    this.roomCode = code;

    this.saveSession();

    this.send({
      type: "join_room",
      game,
      roomCode: code,
      player: {
        id: this.playerId,
        name: this.playerName
      }
    });

    return code;
  }


  /* =======================================================
     LEAVE
     ======================================================= */

  leaveRoom() {

    if (!this.roomCode) {
      return;
    }

    this.send({
      type: "leave_room"
    });

    this.roomCode = null;
    this.roomState = null;

    this.saveSession();

    this.emit("roomLeft");
  }


  /* =======================================================
     GAME ACTIONS
     ======================================================= */

  sendGameAction(
    action,
    payload = {}
  ) {

    return this.send({
      type: "game_action",
      action,
      payload:
        r2OnlineClone(payload)
    });
  }


  sendBid(amount) {

    return this.sendGameAction(
      "bid",
      {
        amount:
          Math.max(
            0,
            Number(amount) || 0
          )
      }
    );
  }


  sendPass() {

    return this.sendGameAction(
      "pass"
    );
  }


  sendTakePlayer(playerId) {

    return this.sendGameAction(
      "take_player",
      {
        playerId
      }
    );
  }


  sendWildcard(
    playerId
  ) {

    return this.sendGameAction(
      "wildcard",
      {
        playerId
      }
    );
  }


  sendCaptain(
    playerId
  ) {

    return this.send({
      type: "captain_update",
      captainId: playerId
    });
  }


  sendTeamUpdate(
    team
  ) {

    return this.send({
      type: "team_update",
      team:
        r2OnlineClone(team)
    });
  }


  sendMatchResult(
    result
  ) {

    return this.send({
      type: "match_result",
      result:
        r2OnlineClone(result)
    });
  }


  /* =======================================================
     DEAL OR NO DEAL
     ======================================================= */

  openDealBox(
    position,
    boxNumber,
    attempt
  ) {

    return this.sendGameAction(
      "open_deal_box",
      {
        position,
        boxNumber,
        attempt
      }
    );
  }


  deal(
    playerId
  ) {

    return this.sendGameAction(
      "deal",
      {
        playerId
      }
    );
  }


  noDeal() {

    return this.sendGameAction(
      "no_deal"
    );
  }


  finishDealRound(
    position
  ) {

    return this.sendGameAction(
      "finish_deal_round",
      {
        position
      }
    );
  }


  /* =======================================================
     STATUS
     ======================================================= */

  getStatus() {

    return {
      connected: this.connected,
      connecting: this.connecting,
      playerId: this.playerId,
      playerName: this.playerName,
      roomCode: this.roomCode,
      roomState:
        r2OnlineClone(
          this.roomState
        )
    };
  }
}


/* =========================================================
   GLOBAL CLIENT
   ========================================================= */

if (typeof window !== "undefined") {

  const R2_ONLINE =
    new R2OnlineClient();

  window.R2_ONLINE_CONFIG =
    R2_ONLINE_CONFIG;

  window.R2OnlineClient =
    R2OnlineClient;

  window.R2_ONLINE =
    R2_ONLINE;


  window.R2_CREATE_ROOM =
    options =>
      R2_ONLINE.createRoom(
        options
      );


  window.R2_JOIN_ROOM =
    (code, options) =>
      R2_ONLINE.joinRoom(
        code,
        options
      );


  window.R2_LEAVE_ROOM =
    () =>
      R2_ONLINE.leaveRoom();


  window.R2_SEND_ACTION =
    (action, payload) =>
      R2_ONLINE.sendGameAction(
        action,
        payload
      );


  console.log(
    "R2 ONLINE CLIENT LOADED"
  );
}


/* =========================================================
   NODE.JS WEBSOCKET SERVER
   =========================================================
   Run:
       node online.js server

   Install:
       npm install ws

   Optional:
       PORT=8080 node online.js server

   The server:
   - creates 6-character rooms
   - allows exactly 2 players
   - keeps room state
   - broadcasts game actions
   - prevents third players
   - handles reconnects
   - sends heartbeats
   - validates message size
   - keeps both players synchronized
   ========================================================= */

if (
  typeof process !== "undefined" &&
  process.versions &&
  process.versions.node &&
  typeof window === "undefined"
) {

  if (
    process.argv.includes("server")
  ) {

    startR2WebSocketServer();
  }
}


function startR2WebSocketServer() {

  let WebSocketServer;
  let crypto;

  try {

    WebSocketServer =
      require("ws").WebSocketServer;

    crypto =
      require("crypto");

  } catch (error) {

    console.error(
      "\nR2 ONLINE SERVER ERROR\n" +
      "Install ws first:\n\n" +
      "npm install ws\n"
    );

    process.exit(1);
  }


  const PORT =
    Number(
      process.env.PORT || 8080
    );


  const rooms =
    new Map();


  const clients =
    new Map();


  /* =======================================================
     SERVER HELPERS
     ======================================================= */

  function randomToken() {

    return crypto.randomBytes(
      24
    ).toString("hex");
  }


  function randomRoomCode() {

    const chars =
      "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    let code = "";

    do {

      code = "";

      for (
        let i = 0;
        i < 6;
        i++
      ) {

        code += chars[
          Math.floor(
            Math.random() *
            chars.length
          )
        ];
      }

    } while (
      rooms.has(code)
    );

    return code;
  }


  function cleanName(name) {

    return String(
      name || ""
    )
      .trim()
      .slice(0, 32)
      .replace(
        /[\u0000-\u001F\u007F]/g,
        ""
      );
  }


  function cleanRoomCode(code) {

    return String(
      code || ""
    )
      .toUpperCase()
      .replace(
        /[^A-Z0-9]/g,
        ""
      )
      .slice(0, 6);
  }


  function send(ws, packet) {

    if (
      !ws ||
      ws.readyState !== 1
    ) {
      return;
    }

    try {

      ws.send(
        JSON.stringify(packet)
      );

    } catch {}
  }


  function broadcast(
    room,
    packet,
    exceptId = null
  ) {

    if (!room) return;

    room.players.forEach(
      player => {

        if (
          player.id === exceptId
        ) {
          return;
        }

        send(
          player.ws,
          packet
        );
      }
    );
  }


  function getPublicRoomState(
    room
  ) {

    return {
      roomCode: room.code,

      game: room.game,

      phase: room.phase,

      hostId: room.hostId,

      sequence: room.sequence,

      players:
        room.players.map(
          player => ({
            id: player.id,
            name: player.name,
            slot: player.slot,
            connected:
              player.ws &&
              player.ws.readyState === 1
          })
        ),

      gameState:
        room.gameState
    };
  }


  function sendRoomState(
    room
  ) {

    room.sequence++;

    const packet = {
      type: "room_state",
      room:
        getPublicRoomState(room),
      sequence:
        room.sequence
    };

    room.players.forEach(
      player => {
        send(
          player.ws,
          packet
        );
      }
    );
  }


  function createRoom(
    code,
    game,
    player,
    ws
  ) {

    const room = {

      code,

      game:
        String(game || "proMax"),

      phase: "waiting",

      hostId:
        player.id,

      sequence: 0,

      players: [],

      gameState: {

        currentPlayer: 1,

        currentPosition: null,

        currentAuction: null,

        teams: {
          player1: [],
          player2: []
        },

        captains: {
          player1: null,
          player2: null
        },

        wildcards: {
          player1: true,
          player2: true
        },

        result: null
      }
    };


    room.players.push({

      id: player.id,

      name:
        cleanName(player.name),

      slot: 1,

      ws,

      token:
        randomToken()
    });


    rooms.set(
      code,
      room
    );


    clients.set(
      ws,
      {
        roomCode: code,
        playerId: player.id
      }
    );


    return room;
  }


  function findPlayer(
    room,
    playerId
  ) {

    if (!room) return null;

    return room.players.find(
      player =>
        player.id === playerId
    ) || null;
  }


  function removePlayer(
    room,
    playerId
  ) {

    if (!room) return;

    const index =
      room.players.findIndex(
        player =>
          player.id === playerId
      );

    if (index === -1) {
      return;
    }

    const player =
      room.players[index];

    room.players.splice(
      index,
      1
    );


    if (
      room.hostId ===
      player.id
    ) {

      room.hostId =
        room.players[0]?.id ||
        null;
    }


    if (!room.players.length) {

      rooms.delete(
        room.code
      );

      return;
    }


    room.players.forEach(
      (item, index2) => {
        item.slot =
          index2 + 1;
      }
    );


    broadcast(
      room,
      {
        type: "player_left",
        playerId,
        sequence:
          ++room.sequence
      }
    );


    sendRoomState(room);
  }


  function attachPlayer(
    room,
    player,
    ws
  ) {

    const existing =
      findPlayer(
        room,
        player.id
      );


    if (existing) {

      existing.ws = ws;

      clients.set(
        ws,
        {
          roomCode: room.code,
          playerId: player.id
        }
      );

      send(
        ws,
        {
          type: "room_joined",
          roomCode: room.code,
          sessionToken:
            existing.token
        }
      );

      sendRoomState(room);

      return existing;
    }


    if (
      room.players.length >= 2
    ) {

      send(
        ws,
        {
          type: "server_error",
          code: "ROOM_FULL",
          message:
            "الغرفة ممتلئة، يوجد لاعبان بالفعل."
        }
      );

      return null;
    }


    const newPlayer = {

      id: player.id,

      name:
        cleanName(player.name),

      slot:
        room.players.length + 1,

      ws,

      token:
        randomToken()
    };


    room.players.push(
      newPlayer
    );


    clients.set(
      ws,
      {
        roomCode: room.code,
        playerId: player.id
      }
    );


    send(
      ws,
      {
        type: "room_joined",
        roomCode: room.code,
        sessionToken:
          newPlayer.token
      }
    );


    broadcast(
      room,
      {
        type: "player_joined",
        player: {
          id: newPlayer.id,
          name: newPlayer.name,
          slot: newPlayer.slot
        },
        sequence:
          ++room.sequence
      },
      newPlayer.id
    );


    if (room.players.length === 2) {
      room.phase = "ready";
    }


    sendRoomState(room);

    return newPlayer;
  }


  function handleCreateRoom(
    ws,
    packet
  ) {

    const player =
      packet.player || {};


    const playerId =
      String(
        player.id || ""
      ).slice(0, 64);


    const playerName =
      cleanName(
        player.name
      );


    if (
      !playerId ||
      !playerName
    ) {

      send(
        ws,
        {
          type: "server_error",
          code: "INVALID_PLAYER",
          message:
            "بيانات اللاعب غير صحيحة."
        }
      );

      return;
    }


    let code =
      cleanRoomCode(
        packet.roomCode
      );


    if (
      !code ||
      code.length !== 6
    ) {
      code = randomRoomCode();
    }


    if (rooms.has(code)) {

      send(
        ws,
        {
          type: "server_error",
          code: "ROOM_EXISTS",
          message:
            "كود الغرفة مستخدم بالفعل."
        }
      );

      return;
    }


    const room =
      createRoom(
        code,
        packet.game,
        {
          id: playerId,
          name: playerName
        },
        ws
      );


    const host =
      room.players[0];


    send(
      ws,
      {
        type: "room_created",
        roomCode: code,
        sessionToken:
          host.token
      }
    );


    sendRoomState(room);
  }


  function handleJoinRoom(
    ws,
    packet
  ) {

    const code =
      cleanRoomCode(
        packet.roomCode
      );


    const player =
      packet.player || {};


    const playerId =
      String(
        player.id || ""
      ).slice(0, 64);


    const playerName =
      cleanName(
        player.name
      );


    if (
      code.length !== 6 ||
      !playerId ||
      !playerName
    ) {

      send(
        ws,
        {
          type: "server_error",
          code: "INVALID_JOIN",
          message:
            "بيانات دخول الغرفة غير صحيحة."
        }
      );

      return;
    }


    const room =
      rooms.get(code);


    if (!room) {

      send(
        ws,
        {
          type: "server_error",
          code: "ROOM_NOT_FOUND",
          message:
            "الغرفة غير موجودة."
        }
      );

      return;
    }


    attachPlayer(
      room,
      {
        id: playerId,
        name: playerName
      },
      ws
    );
  }


  function handleLeaveRoom(
    ws
  ) {

    const info =
      clients.get(ws);

    if (!info) return;

    const room =
      rooms.get(
        info.roomCode
      );

    if (!room) return;

    removePlayer(
      room,
      info.playerId
    );

    clients.delete(ws);
  }


  /* =======================================================
     GAME ACTIONS
     ======================================================= */

  function handleGameAction(
    ws,
    packet
  ) {

    const info =
      clients.get(ws);

    if (!info) return;

    const room =
      rooms.get(
        info.roomCode
      );

    if (!room) return;


    const action =
      String(
        packet.action || ""
      ).slice(0, 64);


    if (!action) {
      return;
    }


    const payload =
      packet.payload &&
      typeof packet.payload === "object"
        ? packet.payload
        : {};


    /* -----------------------------------------------------
       Basic server-authoritative auction state.
       The server stores the latest bid and broadcasts it.
       Full game rules remain in app.js.
       ----------------------------------------------------- */

    if (
      action === "bid"
    ) {

      const amount =
        Number(
          payload.amount
        );


      if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        amount > 2000
      ) {

        send(
          ws,
          {
            type: "server_error",
            code: "INVALID_BID",
            message:
              "قيمة المزايدة غير صحيحة."
          }
        );

        return;
      }


      if (
        !room.gameState.currentAuction
      ) {

        room.gameState.currentAuction = {
          highestBid: amount,
          highestBidder:
            info.playerId
        };

      } else {

        const current =
          Number(
            room.gameState.currentAuction.highestBid
          ) || 0;


        if (amount <= current) {

          send(
            ws,
            {
              type: "server_error",
              code: "BID_TOO_LOW",
              message:
                "المزايدة يجب أن تكون أعلى من السعر الحالي."
            }
          );

          return;
        }


        room.gameState.currentAuction = {

          highestBid: amount,

          highestBidder:
            info.playerId
        };
      }
    }


    if (
      action === "take_player"
    ) {

      room.gameState.currentAuction = null;
    }


    broadcast(
      room,
      {
        type: "game_action",
        action,
        payload,
        senderId:
          info.playerId,
        sequence:
          ++room.sequence
      }
    );


    sendRoomState(room);
  }


  function handleTeamUpdate(
    ws,
    packet
  ) {

    const info =
      clients.get(ws);

    if (!info) return;

    const room =
      rooms.get(
        info.roomCode
      );

    if (!room) return;


    const player =
      findPlayer(
        room,
        info.playerId
      );


    if (!player) return;


    const team =
      Array.isArray(packet.team)
        ? packet.team.slice(0, 20)
        : [];


    const key =
      player.slot === 1
        ? "player1"
        : "player2";


    room.gameState.teams[key] =
      team;


    broadcast(
      room,
      {
        type: "team_update",
        playerId:
          info.playerId,
        team,
        sequence:
          ++room.sequence
      }
    );
  }


  function handleCaptainUpdate(
    ws,
    packet
  ) {

    const info =
      clients.get(ws);

    if (!info) return;

    const room =
      rooms.get(
        info.roomCode
      );

    if (!room) return;


    const player =
      findPlayer(
        room,
        info.playerId
      );


    if (!player) return;


    const key =
      player.slot === 1
        ? "player1"
        : "player2";


    room.gameState.captains[key] =
      String(
        packet.captainId || ""
      ).slice(0, 64);


    broadcast(
      room,
      {
        type: "captain_update",
        playerId:
          info.playerId,
        captainId:
          room.gameState.captains[key],
        sequence:
          ++room.sequence
      }
    );
  }


  function handleMatchResult(
    ws,
    packet
  ) {

    const info =
      clients.get(ws);

    if (!info) return;

    const room =
      rooms.get(
        info.roomCode
      );

    if (!room) return;


    room.gameState.result =
      packet.result || null;


    broadcast(
      room,
      {
        type: "match_result",
        result:
          room.gameState.result,
        sequence:
          ++room.sequence
      }
    );


    sendRoomState(room);
  }


  /* =======================================================
     SERVER
     ======================================================= */

  const wss =
    new WebSocketServer({
      port: PORT,
      maxPayload:
        256 * 1024
    });


  wss.on(
    "connection",
    ws => {

      clients.set(
        ws,
        {
          roomCode: null,
          playerId: null
        }
      );


      send(
        ws,
        {
          type: "connected",
          serverTime:
            Date.now()
        }
      );


      ws.on(
        "message",
        raw => {

          if (
            raw.length >
            256 * 1024
          ) {

            try {
              ws.close(
                1009,
                "Message too large"
              );
            } catch {}

            return;
          }


          let packet;

          try {

            packet =
              JSON.parse(
                raw.toString()
              );

          } catch {

            send(
              ws,
              {
                type: "server_error",
                code: "INVALID_JSON",
                message:
                  "رسالة غير صحيحة."
              }
            );

            return;
          }


          if (
            !packet ||
            typeof packet !== "object"
          ) {
            return;
          }


          switch (packet.type) {

            case "ping":

              send(
                ws,
                {
                  type: "pong",
                  serverTime:
                    Date.now()
                }
              );

              break;


            case "create_room":

              handleCreateRoom(
                ws,
                packet
              );

              break;


            case "join_room":

              handleJoinRoom(
                ws,
                packet
              );

              break;


            case "leave_room":

              handleLeaveRoom(
                ws
              );

              break;


            case "game_action":

              handleGameAction(
                ws,
                packet
              );

              break;


            case "team_update":

              handleTeamUpdate(
                ws,
                packet
              );

              break;


            case "captain_update":

              handleCaptainUpdate(
                ws,
                packet
              );

              break;


            case "match_result":

              handleMatchResult(
                ws,
                packet
              );

              break;


            default:

              send(
                ws,
                {
                  type:
                    "server_error",
                  code:
                    "UNKNOWN_MESSAGE",
                  message:
                    "نوع الرسالة غير معروف."
                }
              );
          }

        }
      );


      ws.on(
        "close",
        () => {

          const info =
            clients.get(ws);

          if (!info) return;


          const room =
            rooms.get(
              info.roomCode
            );


          if (room) {

            const player =
              findPlayer(
                room,
                info.playerId
              );


            if (player) {

              /*
                لا نحذف اللاعب فورًا.
                نتركه 30 ثانية حتى يستطيع
                إعادة الاتصال بنفس الـ ID.
              */

              player.ws = null;


              broadcast(
                room,
                {
                  type:
                    "player_disconnected",
                  playerId:
                    info.playerId,
                  sequence:
                    ++room.sequence
                }
              );


              setTimeout(
                () => {

                  const stillRoom =
                    rooms.get(
                      room.code
                    );

                  if (!stillRoom) {
                    return;
                  }


                  const stillPlayer =
                    findPlayer(
                      stillRoom,
                      info.playerId
                    );


                  if (
                    stillPlayer &&
                    !stillPlayer.ws
                  ) {

                    removePlayer(
                      stillRoom,
                      info.playerId
                    );
                  }

                },
                30000
              );
            }
          }


          clients.delete(ws);
        }
      );

    }
  );


  /* =======================================================
     SERVER CLEANUP
     ======================================================= */

  setInterval(
    () => {

      rooms.forEach(
        room => {

          room.players =
            room.players.filter(
              player =>
                player.ws ||
                Date.now() -
                  (player.lastSeen || Date.now()) <
                  60000
            );


          if (!room.players.length) {

            rooms.delete(
              room.code
            );
          }

        }
      );

    },
    60000
  );


  console.log(
    "\n========================================"
  );

  console.log(
    " R2 FOOTBALL GAMES — WEBSOCKET SERVER"
  );

  console.log(
    "========================================"
  );

  console.log(
    ` WebSocket: ws://localhost:${PORT}`
  );

  console.log(
    ` Rooms: ${rooms.size}`
  );

  console.log(
    " Max players per room: 2"
  );

  console.log(
    " Status: READY"
  );

  console.log(
    "========================================\n"
  );
}


/* =========================================================
   END
   ========================================================= */
