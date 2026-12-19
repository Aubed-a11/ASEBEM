-- Une base par microservice (patron Database per Service)
create database identity;
create database member;
create database social;
create database moderation;
create database notification;
create database assistant;
create database games;
\c assistant
create extension if not exists vector;
