from django.db.models import Count
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.core.audit import audit
from apps.core.models import AuditLog
from apps.core.permissions import IsAdminRole, is_admin
from apps.forests.models import Plant

from .models import CommunityPost, PostStatus
from .serializers import AdminReplySerializer, PostDetailSerializer, PostSerializer, ReplySerializer


class PostViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    """Community Help. Every farmer sees every post; replies from staff can carry the expert badge."""

    queryset = CommunityPost.objects.none()

    def get_queryset(self):
        qs = CommunityPost.objects.select_related("author").prefetch_related("photos").annotate(reply_count=Count("replies")).order_by("-created_at")
        params = self.request.query_params
        if params.get("status") in PostStatus.values:
            qs = qs.filter(status=params["status"])
        if params.get("mine") in ("1", "true"):
            qs = qs.filter(author=self.request.user)
        if self.action == "retrieve":
            qs = qs.prefetch_related("replies__author")
        return qs

    def get_serializer_class(self):
        return PostDetailSerializer if self.action == "retrieve" else PostSerializer

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @extend_schema(request=ReplySerializer, responses={201: ReplySerializer})
    @action(detail=True, methods=["post"])
    def replies(self, request, pk=None):
        post = self.get_object()
        ser = ReplySerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(post=post, author=request.user, is_expert=False)
        return Response(ser.data, status=201)

    @extend_schema(request=None, responses=PostDetailSerializer)
    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        post = self.get_object()
        if post.author_id != request.user.pk and not is_admin(request.user):
            raise PermissionDenied("Only the person who posted can mark this resolved.")
        post.status = PostStatus.RESOLVED
        post.resolved_at = timezone.now()
        post.save(update_fields=["status", "resolved_at", "updated_at"])
        return Response(PostDetailSerializer(self.get_object(), context={"request": request}).data)


class MyPlantsView(generics.GenericAPIView):
    """Plants from the farmer's own food forests, for the 'Plant / Tree' picker."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        plants = Plant.objects.filter(food_forest__owner=request.user).select_related("food_forest").order_by("plant", "breed")
        return Response(
            [
                {"id": p.id, "label": f"{p.plant} — {p.breed}" if p.breed else p.plant, "tier": p.tier, "food_forest": p.food_forest.name}
                for p in plants
            ]
        )


class AdminPostViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Manage Community Posts."""

    permission_classes = [IsAdminRole]
    queryset = CommunityPost.objects.none()

    def get_queryset(self):
        qs = CommunityPost.objects.select_related("author").prefetch_related("photos", "replies__author").annotate(reply_count=Count("replies")).order_by("-created_at")
        status = self.request.query_params.get("status")
        if status in PostStatus.values:
            qs = qs.filter(status=status)
        return qs

    def get_serializer_class(self):
        return PostDetailSerializer if self.action == "retrieve" else PostSerializer

    @extend_schema(request=AdminReplySerializer, responses={201: ReplySerializer})
    @action(detail=True, methods=["post"])
    def replies(self, request, pk=None):
        post = self.get_object()
        ser = AdminReplySerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        as_expert = ser.validated_data.pop("as_expert")
        reply = ser.save(post=post, author=request.user, is_expert=as_expert)
        if post.status == PostStatus.OPEN:
            post.status = PostStatus.ANSWERED
            post.save(update_fields=["status", "updated_at"])
        return Response(ReplySerializer(reply).data, status=201)

    @extend_schema(request=None, responses=PostDetailSerializer)
    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        post = self.get_object()
        post.status = PostStatus.RESOLVED
        post.resolved_at = timezone.now()
        post.save(update_fields=["status", "resolved_at", "updated_at"])
        return Response(PostDetailSerializer(self.get_object(), context={"request": request}).data)

    def perform_destroy(self, instance):
        audit(self.request, AuditLog.Action.DELETE, target=instance, plant=instance.plant_label, author=instance.author_id)
        instance.delete()
