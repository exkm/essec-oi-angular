# essec-oi-angular
One Identity Angular Projekt für ESSEC Uni

französische Uni: https://www.essec.edu/

This Project is forked from the directory imxweb from Branch v92 of the repository https://github.com/OneIdentity/IdentityManager.Imx.
Commit: 048e0cc - Sync repo from v92 to v92 20250729070655 (#348)

## Development requirements
nodejs - installation with the help of nvm (node version manager) recommended

open console in the root folder of this project and execute this commands:
```Shell
npm install -g @angular/cli # angular commands are installed
npm install # all dependencies of the project are installed
npm run build qbm
npm run build qer 
```
To ensure that all extensions works fine, you have to build all libraries with the command "npm run build {project}". After that only the projects with changes have to rebuild.
Connect to an API Server with changing the file "projects/qer-app-portal/src/enviroments/enviroment.ts". Change the clientUrl of the object enviroment to the API of the API Server. The protocol has to be https.

## Build
You must run "npm run build" for all projects that you have changed after the last build of this project, or run "npm run build:watch {project}" to get the changes immediately.

Run "npm run build:watch qer" to build and watch the library qer

Run "npm run start qer-app-portal" to build and watch the Web Portal

## Deployment 

Static modules for Web Portal:

Run "npm run build qer-app-portal". 

Go to dist/qer-app-portal.

Delete the "html" folder, if it is present.

Zip all files. The ZIP file should only contain the files, not the project folder.

Change the name of the ZIP file to "Html_qer-app-portal.zip". 

Go to the Server where the API Server is hostet:

Create folder custom in "C:\inetpub\wwwroot\ApiServer\bin\imxweb", if there is no folder. 
