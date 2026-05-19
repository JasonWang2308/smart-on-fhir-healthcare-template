// Copy this file to config.js and edit the values for your deployment.
const HOST = "localhost";   // change to your VM IP or domain when deploying
const CONFIG = {
  FHIR_BASE:   `https://launch.smarthealthit.org/v/r4/fhir`, // public SMART sandbox
  AUTH_BASE:   `http://${HOST}:5287`,                       // AuthApi backend
  OAUTH_BASE:  `http://${HOST}:8080`,                       // OAuth server
  FRONTEND_BASE: `http://${HOST}:5501`                      // this frontend
};
