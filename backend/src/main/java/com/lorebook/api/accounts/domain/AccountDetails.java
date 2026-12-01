package com.lorebook.api.accounts.domain;

import com.lorebook.api.projects.domain.Project;
import java.util.List;

public record AccountDetails(AccountSummary user, List<Project> projects) {
}
