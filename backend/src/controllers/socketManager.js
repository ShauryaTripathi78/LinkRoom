import { Server } from "socket.io"


let connections = {}
let messages = {}
let timeOnline = {}
let screenSharers = {}

const findUserRoom = (socketId) => {
    return Object.entries(connections)
        .reduce(([room, isFound], [roomKey, roomValue]) => {
            if (!isFound && roomValue.includes(socketId)) {
                return [roomKey, true];
            }
            return [room, isFound];
        }, ['', false]);
};

export const connectToSocket = (server) => {
    const allowedOrigin = process.env.FRONTEND_URL
        ? process.env.FRONTEND_URL.trim().replace(/\/$/, "")
        : "*";

    const io = new Server(server, {
        cors: {
            origin: allowedOrigin,
            methods: ["GET", "POST"],
            allowedHeaders: ["*"],
            credentials: true
        }
    });


    io.on("connection", (socket) => {

        console.log("SOMETHING CONNECTED")

        socket.on("join-call", (path) => {

            if (connections[path] === undefined) {
                connections[path] = []
            }
            connections[path].push(socket.id)

            timeOnline[socket.id] = new Date();

            // connections[path].forEach(elem => {
            //     io.to(elem)
            // })

            for (let a = 0; a < connections[path].length; a++) {
                io.to(connections[path][a]).emit("user-joined", socket.id, connections[path])
            }

            if (messages[path] !== undefined) {
                for (let a = 0; a < messages[path].length; ++a) {
                    io.to(socket.id).emit("chat-message", messages[path][a]['data'],
                        messages[path][a]['sender'], messages[path][a]['socket-id-sender'])
                }
            }

            if (screenSharers[path] !== undefined) {
                io.to(socket.id).emit("screen-share", screenSharers[path], true)
            }

        })

        socket.on("signal", (toId, message) => {
            io.to(toId).emit("signal", socket.id, message);
        })

        socket.on("screen-share", (isSharing) => {
            const [matchingRoom, found] = findUserRoom(socket.id);
            if (found === true) {
                if (isSharing) {
                    screenSharers[matchingRoom] = socket.id;
                } else if (screenSharers[matchingRoom] === socket.id) {
                    delete screenSharers[matchingRoom];
                }
                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("screen-share", socket.id, isSharing);
                });
            }
        })

        socket.on("chat-message", (data, sender) => {

            const [matchingRoom, found] = findUserRoom(socket.id);

            if (found === true) {
                if (messages[matchingRoom] === undefined) {
                    messages[matchingRoom] = []
                }

                messages[matchingRoom].push({ 'sender': sender, "data": data, "socket-id-sender": socket.id })
                console.log("message", matchingRoom, ":", sender, data)

                connections[matchingRoom].forEach((elem) => {
                    io.to(elem).emit("chat-message", data, sender, socket.id)
                })
            }

        })

        socket.on("disconnect", () => {

            var diffTime = Math.abs(timeOnline[socket.id] - new Date())

            var key

            for (const [k, v] of JSON.parse(JSON.stringify(Object.entries(connections)))) {

                for (let a = 0; a < v.length; ++a) {
                    if (v[a] === socket.id) {
                        key = k

                        for (let a = 0; a < connections[key].length; ++a) {
                            io.to(connections[key][a]).emit('user-left', socket.id)
                        }

                        var index = connections[key].indexOf(socket.id)

                        connections[key].splice(index, 1)

                        if (screenSharers[key] === socket.id) {
                            delete screenSharers[key]
                        }

                        if (connections[key].length === 0) {
                            delete connections[key]
                            delete screenSharers[key]
                        }
                    }
                }

            }


        })


    })


    return io;
}

