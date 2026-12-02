package com.lorebook.api.projects.application;

public class ContentUnavailable extends RuntimeException {

    public ContentUnavailable(String message) {
        super(message);
    }
}
