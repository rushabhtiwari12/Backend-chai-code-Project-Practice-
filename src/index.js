import connectDB from "./db/mongoose_db.js";
import dotenv from 'dotenv'

dotenv.config({
    path: './env'
})

connectDB();
