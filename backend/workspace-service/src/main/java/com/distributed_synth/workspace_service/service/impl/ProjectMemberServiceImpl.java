package com.distributed_synth.workspace_service.service.impl;

import com.distributed_synth.common_library.dto.UserDto;
import com.distributed_synth.common_library.error.ResourceNotFoundException;
import com.distributed_synth.common_library.security.AuthUtil;
import com.distributed_synth.workspace_service.client.AccountClient;
import com.distributed_synth.workspace_service.dto.member.InviteMemberRequest;
import com.distributed_synth.workspace_service.dto.member.MemberResponse;
import com.distributed_synth.workspace_service.dto.member.UpdateMemberRoleRequest;
import com.distributed_synth.workspace_service.entity.Project;
import com.distributed_synth.workspace_service.entity.ProjectMember;
import com.distributed_synth.workspace_service.entity.ProjectMemberId;
import com.distributed_synth.workspace_service.mapper.ProjectMemberMapper;
import com.distributed_synth.workspace_service.repository.ProjectMemberRepository;
import com.distributed_synth.workspace_service.repository.ProjectRepository;
import com.distributed_synth.workspace_service.service.ProjectMemberService;
import jakarta.transaction.Transactional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@RequiredArgsConstructor
@Transactional
public class ProjectMemberServiceImpl implements ProjectMemberService {

    ProjectMemberRepository projectMemberRepository;
    ProjectRepository projectRepository;
    ProjectMemberMapper projectMemberMapper;
    AuthUtil authUtil;
    AccountClient accountClient;

    @Override
    @PreAuthorize("@security.canViewMembers(#projectId)")
    public List<MemberResponse> getProjectMembers(Long projectId) {
        return projectMemberRepository.findByIdProjectId(projectId)
                .stream()
                .map(this::toEnrichedMemberResponse)
                .toList();
    }

    @Override
    @PreAuthorize("@security.canManageMembers(#projectId)")
    public MemberResponse inviteMember(Long projectId, InviteMemberRequest request) {
        Long userId = authUtil.getCurrentUserId();
        Project project = getAccessibleProjectById(projectId, userId);

        UserDto invitee = accountClient.getUserByEmail(request.username()).orElseThrow(
                () -> new ResourceNotFoundException("User", request.username())
        );

        if(invitee.id().equals(userId)) {
            throw new RuntimeException("Cannot invite yourself");
        }

        ProjectMemberId projectMemberId = new ProjectMemberId(projectId, invitee.id());

        if(projectMemberRepository.existsById(projectMemberId)) {
            throw new RuntimeException("Cannot invite once again");
        }

        ProjectMember member = ProjectMember.builder()
                .id(projectMemberId)
                .project(project)
                .projectRole(request.role())
                .invitedAt(Instant.now())
                .build();

        projectMemberRepository.save(member);

        return projectMemberMapper.toProjectMemberResponseFromMember(member);
    }

    @Override
    @PreAuthorize("@security.canManageMembers(#projectId)")
    public MemberResponse updateMemberRole(Long projectId, Long memberId, UpdateMemberRoleRequest request) {
        Long userId = authUtil.getCurrentUserId();
        Project project = getAccessibleProjectById(projectId, userId);

        ProjectMemberId projectMemberId = new ProjectMemberId(projectId, memberId);
        ProjectMember projectMember = projectMemberRepository.findById(projectMemberId).orElseThrow();

        projectMember.setProjectRole(request.role());

        projectMemberRepository.save(projectMember);

        return projectMemberMapper.toProjectMemberResponseFromMember(projectMember);
    }

    @Override
    @PreAuthorize("@security.canManageMembers(#projectId)")
    public void removeProjectMember(Long projectId, Long memberId) {
        Long userId = authUtil.getCurrentUserId();
        Project project = getAccessibleProjectById(projectId, userId);

        ProjectMemberId projectMemberId = new ProjectMemberId(projectId, memberId);
        if(!projectMemberRepository.existsById(projectMemberId)) {
            throw new RuntimeException("Member not found in project");
        }

        projectMemberRepository.deleteById(projectMemberId);
    }

    ///  INTERNAL FUNCTIONS

    public Project getAccessibleProjectById(Long projectId, Long userId) {
        return projectRepository.findAccessibleProjectById(projectId, userId).orElseThrow();
    }

    private MemberResponse toEnrichedMemberResponse(ProjectMember member) {
        Long memberUserId = member.getId().getUserId();
        UserDto user = null;
        try {
            user = accountClient.getUserById(memberUserId);
        } catch (Exception ignored) {
        }

        return new MemberResponse(
                memberUserId,
                user != null ? user.username() : "",
                user != null ? user.name() : "Unknown User",
                member.getProjectRole(),
                member.getInvitedAt()
        );
    }
}
