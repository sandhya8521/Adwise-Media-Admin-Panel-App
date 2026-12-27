//const express = require("express");
//const cors = require("cors");
 //add extra line for meta api key intergration
//const helmet = require("helmet");
//const compression = require("compression");
//const rateLimit = require("express-rate-limit");
 //end 
//const app = express();

//app.use(cors());
//app.use(express.json());
//app.use(helmet()); // add extra line for meta
//app.use(compression()); // add extra line for meta
// Test route
//app.get("/", (req, res) => {
  //res.send("Backend is running 🚀");
//});
 //add extra line for meta 
//app.use(
  //cors({
    //origin: process.env.FRONTEND_URL,
    //credentials: true,
  //})
//);

//app.use(
  //express.json({
    //limit: "2mb",
  //})
//);

//app.use(
  //rateLimit({
    //windowMs: 15 * 60 * 1000,
    //max: 300,
    //standardHeaders: true,
  //})
//);

//module.exports = app;